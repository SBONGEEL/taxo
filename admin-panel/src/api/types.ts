/** أنواعُ ما تردّه الخلفية — مرآةٌ حرفية لـ`backend/app/models/enums.py`
 * و`backend/app/schemas/`.
 *
 * **تُنسخ ولا تُكتب**: اتحادٌ يُخترع في الواجهة يبني عليه المنطق حالاً لا
 * وجود لها — وهو ما وقع مرتين في تطبيق الكبتن قبل أن يُكتب `check:enums`،
 * الذي يعمل هنا كذلك.
 */

// **شكلُ الفُتات يسكن حيث يُبنى** (`lib/breadcrumbs.ts`) لا هنا — وهذا الملفُّ
// مرآةُ الخلفية، والفُتاتُ الشيءُ الوحيدُ في الحمولة **يصنعه العميل**.
// و`import type` يُمحى عند التصريف، **فلا مستوردَ في وقت التشغيل ولا دورة**.
import type { Crumb } from "@/lib/breadcrumbs";

export type CountryCode = "JO" | "LY" | "DZ";
/** **حالُ السوق** (SPEC §٧٤-أ/٢) — مرآةُ `MarketStatus` في الخلفية (`check:enums`). */
export type MarketStatus = "open" | "closed";
/** **ما يراه التسجيلُ من الدولة** — مرآةُ `SignupState`: `open` تُختار · `soon` «قريباً» · `stopped` «متوقفة» · `hidden` لا تُرسم. */
export type SignupState = "open" | "soon" | "hidden" | "stopped" | "visible";
export type Currency = "JOD" | "LYD" | "DZD";
export type UserRole = "rider" | "driver" | "admin" | "support" | "owner" | "payment_reviewer" | "card_seller";

export interface User {
  id: string;
  /** `null` للمشرف — يدخل باسمِ مستخدمٍ لا برقم (SPEC §25.9). */
  phone: string | null;
  name: string;
  role: UserRole;
  /** **كلُّ ما يملكه من أدوار** — تنشرها الخلفيةُ منذ نموذج الأدوار (§21).
   *  وبها تعرف اللوحةُ أن الحسابَ **بمحفظتين** فتسأل عن أيِّهما، بدل أن
   *  تُخمِّن أو تسأل عن كلِّ حساب. */
  roles: UserRole[];
  country_code: CountryCode;
  is_blocked: boolean;
  /** **حظرُ دور الراكب وحدَه** (SPEC §21.6، `0134`) — `null` مفتوح؛ والكبتنُ في الحساب نفسِه يبقى يعمل. */
  rider_blocked_at?: string | null;
  /** **حسابُ تجربة** (SPEC §٦٥-ج) — قراءةٌ وحدَها: تُرسم به شارةُ «حساب تجربة»، ولا بابَ في اللوحة يكتبه. */
  is_test: boolean;
  /** **بصمةُ صورة الراكب** (أمرُ المالك ١٦/١٢ الثاني) — `null` بلا صورة؛ وإلا تُطلب من `GET /admin/users/{id}/photo` لرأس ملفّه وصفِّ القائمة. */
  photo_rev?: string | null;
  /** **محجوبةٌ ببلاغ كبتن** — تُعرض للمشرف بشارتها، ولا يراها الكبتن حتى يُفصل البلاغ. */
  photo_hidden_at?: string | null;
  phone_verified: boolean;
  /** **الرقمُ محجوزٌ ولا يُملَك** — من سجّل ببريده (قرارُ المالك 2026-08-31).
   *
   *  **ولا يُشتقّ من `phone_verified === false`**: لتلك معنيان — حسابٌ أُنشئ
   *  والمفتاحُ مطفأٌ للطوارئ (**كاملُ الصلاحية**)، وحسابٌ سجّل ببريده
   *  (**محدودٌ عمداً**) — والسطرُ المعروضُ لهما مختلف. */
  phone_pending: boolean;
  /** **السببُ والطريقُ لمن أوقفته حملةُ تأكيد الأرقام** — أو `null`.
   *
   *  **وحالٌ مستقلّةٌ عن `is_blocked` لا تُخلط به** (§32٫٤): ذاك قرارُ مشرفٍ
   *  بسببٍ مكتوب، **وهذه آليّةٌ تشفي نفسَها بتأكيد الرقم**. ومن يقرأ «نشط»
   *  عن حسابٍ أوقفته الحملةُ يقرأ غيرَ الواقع.
   *
   *  **والنصُّ يأتي مبنيّاً من الخلفية** — «التطبيقُ لا يكتب عربيّةً لخطأٍ
   *  سمّاه الخادم». */
  suspension: { title?: string; body?: string; [key: string]: string | undefined } | null;
  /** بريدُه إن أثبته — و`null` تعني لا بريدَ مُثبَت. */
  email: string | null;
  marketing_push_enabled: boolean;
  created_at: string;
  /** **حسابُه كابتناً معتمداً** (`drivers.id`) — في صفوف القائمة وحدَها، برقمٍ واحدٍ أو بحسابٍ بدورَين (أمرُ المالك ٣١/١٢) */
  approved_driver_id?: string | null;
  /** **مدينةُ السكن** (§١٣١) — `null` لم تُحدَّد */
  city_id?: string | null;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
  /** **لحظةُ الانتهاء لا مدّتُه**: الخلفيةُ ترسل `expires_at` (ISO)، وكان هذا
   *  النوع يكتب `expires_in: number` — حقلاً لا يُرسل أبداً. لم يقرأه أحدٌ بعد،
   *  فبقي كذبةً نائمة: أوّلُ من يبني تجديداً استباقياً للتوكن منه يقرأ
   *  `undefined`. كشفه `check:config` حين اتّسع لأجوبة المصادقة. */
  expires_at: string;
}

export interface AuthResponse {
  user: User;
  tokens: TokenPair;
}

/** جوابُ الدخول — إمّا جلسةٌ كاملة، وإمّا تحدٍّ ثانٍ **بلا توكن** (12-د).
 *
 * شكلٌ واحدٌ لا اتحادٌ بين شكلين، كما تردّه الخلفية: `totp_required` يُفحص
 * أولاً، وحين يكون `true` فـ`user` و`tokens` غائبان — ولا توكنَ قبل العاملين.
 */
export interface LoginResponse {
  totp_required: boolean;
  user: User | null;
  tokens: TokenPair | null;
  challenge_token: string | null;
  expires_in: number | null;
}

export interface TotpStatus {
  enrolled: boolean;
  confirmed: boolean;
  confirmed_at: string | null;
  recovery_verified_at: string | null;
  recovery_codes_remaining: number;
  required: boolean;
}

export interface TotpEnrollment {
  secret: string;
  uri: string;
  digits: number;
  period_seconds: number;
}

export interface TotpConfirmation {
  confirmed_at: string;
  /** تُعرض **مرةً واحدة** ولا يعيدها أي مسار — فالشاشةُ التي تعرضها هي الوحيدة. */
  recovery_codes: string[];
}

export interface SecurityPolicy {
  admin_totp_required: boolean;
  my_factor: TotpStatus;
}

export interface CountryConfig {
  /** **كم يستمرّ البحثُ عن كابتن** في هذا السوق بالثواني (إعدادُ التوزيع في اللوحة) — تقوله شاشةُ البحث للراكب */
  search_seconds?: number;
  country_code: CountryCode;
  /** **اسمُ الدولة بلغة الطلب** (SPEC §٧٤-أ/٤) — منه يُسمّي مُختارُ الدولة كلَّ سوقٍ بلا نصٍّ مكتوبٍ في التطبيق. */
  name: string;
  /** **مفتوحةٌ أم مغلقة** — المغلقةُ تُنشر للدخول، ولا يُطلب فيها جديد. */
  status: MarketStatus;
  /** **ما يراه التسجيل** — يختاره المالكُ للمغلقة من «الدول». */
  signup: SignupState;
  /** **صندوقُ نطاق الخدمة** `[جنوب، شمال، غرب، شرق]` — يخمّن به المُختارُ من الموقع. */
  area: number[];
  currency: Currency;
  /** **علامةُ العملة واسمُها وخاناتُها من الخلفية** (SPEC §٧٣-ج/٢) — «د.أ» · «دينار أردني» · `3`، و«د.ج» · `0`.
   *  **ولا تُكتب في الواجهة**: منها يُملأ سجلُّ العملات (`registerCurrencies`) فتقرؤه كلُّ صياغةٍ للمال. */
  currency_label: string;
  currency_name: string;
  currency_decimals: number;
  /** خاناتُ العرض (SPEC §٧٣-ج/٧) — للرسم وحدَه، ولا تنزل عن `currency_decimals` */
  display_decimals: number;
  /** الصحيحُ بلا كسور (أمرُ المالك ٢٠٢٦-١١-١٩) — «8 د.ل» لا «8.000» */
  display_trim_whole?: boolean;
  features: Record<string, boolean>;
  vehicle_categories: string[];
  /** **وجوهُ ما يُطلب في السوق** (SPEC §٦٧) — ما يراه التطبيقان؛ واللوحةُ تقرأ الفئاتِ كاملةً من «فئات الرحلة». */
  ride_categories: Array<{ key: string; name: string; icon: string; description: string | null; seats: number }>;
  dial_code: string;
  national_number_length: number;
  /** **بادئاتُ الجوّال** (أمرُ المالك ٢٠٢٦-١١-٢١) — من `core/phone.py`؛ وغيابُها (خادمٌ أقدم) لا يمنع شيئاً */
  mobile_prefixes?: string[];
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  quiet_hours_timezone: string | null;
  /** **حسابُ كليك المستقبِل لهذا السوق** — يُضبط من اللوحة، ويُقرأ هنا فلا
   *  يكتب التطبيقُ رقماً من عنده. **و`null` تعني «لم يُضبط»**: تُخفى القناةُ
   *  كلُّها حينها — شاشةٌ تطلب تحويلاً بلا رقمٍ تُنتج حوالةً ضائعة. */
  cliq_alias: string | null;
  verification: string;
  verification_channels: string[];
  otp_length: number | null;
  /** **أيُعرض بابُ «سجّل ببريدك» في هذا السوق؟** — العقدُ والمفتاحُ معاً.
   *
   *  **وليس عضواً في `verification_channels`**: تلك تُثبت **ملكيةَ الرقم**،
   *  والبريدُ يُثبت البريد — وخلطُهما يفتح حساباً كاملَ الصلاحية برقمٍ لم
   *  يملكه أحد. */
  email_signup: boolean;
  /** **التقريبُ في هذا السوق كما يصل التطبيقين** (SPEC §٧٠-ج/٢) — من `payment_settings` بعينه وبانيه الواحد
   *  (`country_config.build`). **مرآةٌ لما يُنشر** (`check:config`)، **ولا تقرؤه اللوحةُ من هنا**: يُضبط ويُقرأ في «سياسات الدفع»
   *  من الصفِّ نفسِه (`PaymentSetting.rounding_*`) — كإخوته في هذا النوع. */
  rounding_enabled: boolean;
  /** الوحدةُ نصّاً بثلاث خانات (`"0.500"`) — مضبوطةً ولو كان مطفأً */
  rounding_unit: string;
  rounding_mode: RoundingMode;
  /** **ترتيبُ طرق الدفع** (أمرُ المالك ٢٠٢٦-١١-١٣) — وأوّلُها المقترحُ مسبقاً؛ وفارغٌ «كما كان». عرضٌ لا إذن */
  payment_method_order: PaymentOrderKey[];
  /** **الدفعُ بالعملات الرقميّة أوّلاً** (MoonPay Commerce، ٢٠٢٦-١١-١٤) — حقلٌ مستقلٌّ: القائمةُ أعلاه بلا «crypto» فلا يتغيّر ما ترسمه
   *  النسخُ المثبَّتة */
  crypto_first?: boolean;
  /** **أزرارُ الشريط العائم لكلِّ تطبيق** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧) — مفاتيحُ وجهاتٍ مرتّبةٌ من اليمين والرئيسيّةُ في الوسط؛ وغيابُه
   *  = الشريطُ الافتراضيّ (`lib/nav-bar.ts`) */
  nav_bars?: { rider?: string[]; captain?: string[]; supervisor?: string[] };
}

/** **اتجاهُ التقريب** — مرآةُ `RoundingMode` في الخلفية (`check:enums`)، واسمُه بالعربية في `ROUNDING_MODE_LABEL`. */
export type RoundingMode = "nearest" | "up" | "down";

/** **طرقُ الدفع كما يرتّبها المالكُ لكلِّ سوق** — مرآةُ `PaymentOrderKey` في الخلفية (`check:enums`). ترتيبُ عرضٍ لا إذن. */
export type PaymentOrderKey = "crypto" | "card" | "wallet" | "cliq" | "cash";

/** قاعدةُ حقلٍ واحدة كما تنشرها `GET /config`. */
export interface FieldRule {
  type: "text" | "number" | "choice" | "boolean";
  required: boolean;
  label?: string;
  min_length?: number;
  max_length?: number;
  min?: number;
  max?: number;
  choices?: string[];
  /** الشروطُ قائمةً تُعلَّم لحظةَ الكتابة — نصُّها من الخلفية لا يُصاغ هنا. */
  conditions?: { key: string; label: string }[];
  messages: Record<string, string>;
}

/** **وضعُ الضيف لكلِّ تطبيق** (SPEC §٧٦-ن/٤) — زرُّ «تجربة كضيف» حيث هو مشتعل */
export interface GuestModeConfig {
  rider: boolean;
  driver: boolean;
}

/** **تطبيقٌ وأين يُنزَّل** (زرُّ «كن سائقاً / كن راكباً» في التطبيقين) — والرابطان من حقلَي المتجر في «الموقع» */
export interface AppLink {
  package: string;
  download_url: string;
}

export interface AppLinks {
  rider: AppLink;
  driver: AppLink;
}

/** **دولةٌ غيرُ سوقٍ في مُنتقي الهاتف** (البند ٥) — مرآةُ `SignupCountryOut`. **واللوحةُ لا ترسمها من هنا**: تقرأ «دولَ المُنتقي»
 *  من بابها (`listSignupCountries`) بمحاولاتها، والمرآةُ هنا لأن `/config` واحدٌ للثلاثة (`check:config`). */
export interface SignupCountry {
  code: string;
  name: string;
  dial_code: string;
  state: SignupState;
}

export interface AppConfig {
  app: string;
  auth: { verification: string; otp_length: number | null };
  countries: CountryConfig[];
  /** غيرُ الأسواق بحالها (البند ٥) — يرسمها التطبيقان؛ واللوحةُ تقرأ بابَها */
  signup_countries: SignupCountry[];
  providers: Record<string, Record<string, string | undefined>>;
  default_country_code: CountryCode;
  /** **دولةُ الشبكة** (رأسُ Cloudflare) — أوّلُ تخمينٍ لمُختار الدولة؛ و`null` حين لا رأسَ أو لا سوقَ بها (§٧٤-أ/٤). */
  network_country: CountryCode | null;
  /** **دولةُ الشبكة خاماً** (SPEC §٧٦-ن/٦) — للتطبيقين؛ واللوحةُ تقرأ `/config` لبادئة الهاتف وحدَها */
  network_region: string | null;
  /** **رابطا تنزيل التطبيقين** — للتطبيقين؛ ويُحرَّران من «الموقع» حقلَي المتجر */
  app_links: AppLinks;
  /** **المظهرُ الموسميّ** (٢٠٢٦-١٢-١٠) — وضعُ الثلج في الافتتاحيّة، عامٌّ لا لدولة؛ وغيابُه = خادمٌ أقدم (لا يتغيّر المحفوظ) */
  seasonal?: SeasonalConfig;
  /** **وضعُ الضيف لكلِّ تطبيق** (SPEC §٧٦-ن/٤) — ويُدار من بطاقة «وضع الضيف» في الإصدارات */
  guest_mode?: GuestModeConfig;
  /** قواعدُ التحقق مُشتقّةً من مخططات الخلفية (SPEC ١٧.٣) — لا نسخةَ منها هنا. */
  validation: Record<string, Record<string, FieldRule>>;
  /** **أنصافُ أقطار البحث** من `geo` في الخلفية (§٦٢-ب/٤٨) — ورقةُ الطلب تقول نطاقَها منها، **ولا رقمَ يُكتب هنا**. */
  dispatch: { search_radius_km: number; max_search_radius_km: number; gendered_max_search_radius_km: number };
}

// ------------------------------------------------------------ الحملات

/** `segment` محجوزةٌ للمرحلة 12 وترفضها الخلفية اليوم برسالة صريحة. */
export type CampaignAudience =
  "all_riders" | "all_drivers" | "by_country" | "segment";

export type CampaignStatus = "draft" | "scheduled" | "sent" | "cancelled";

/** `skipped` ليست فشلاً: الفرق بين «لم نرسل عمداً» و«أرسلنا فلم يصل». */
export type DeliveryStatus = "sent" | "failed" | "skipped";

export interface Campaign {
  id: string;
  title: string;
  body: string;
  audience: CampaignAudience;
  country_code: CountryCode | null;
  status: CampaignStatus;
  scheduled_at: string | null;
  sent_at: string | null;
  sent_count: number;
  created_at: string;
  /** **المدينة/الولاية** (البند ١٩) — منطقةُ تسعير، و`null` الدولةُ كلُّها */
  zone_id: string | null;
  activity: CampaignActivity | null;
  /** **مرشِّحُ «إرسال إشعار»** (§١٤٣) */
  audience_filter?: QuickFilter | null;
  /** **شاشةٌ تفتحها النقرة** (§١٤٣) */
  link?: string | null;
  /** **صورةُ الإشعار** (أمرُ المالك ١٠/١٢ الثالث/ب/٦) */
  image_id?: string | null;
}

/** **قوالبُ الإشعارات** (أمرُ المالك ١٠/١٢ الثالث/ب/٥) — قوالبُ الكابتن غيرُ قوالب الراكب */
export type TemplateRole = "captain" | "rider";
export interface NotificationTemplate {
  id: string;
  topic_id: string;
  role: TemplateRole;
  title: string;
  body: string;
  link: string | null;
  sort_order: number;
  hidden: boolean;
}
export interface NotificationTemplateTopic {
  id: string;
  country_code: CountryCode;
  name_ar: string;
  sort_order: number;
  hidden: boolean;
  templates: NotificationTemplate[];
}
/** **صورةُ الإشعار بعد الضغط** (ب/٦) */
export interface NotificationImage {
  id: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
}

/** **المرشِّحُ الجاهز** (§١٤٣) — `Literal` في الخلفية؛ والقيمُ الأربعُ في `components/QuickNotify.tsx` (`PRESETS`) والخادمُ يرفض غيرَها */
export interface QuickFilter {
  preset: string | null;
  city_ids: string[];
}

/** **الحال** (البند ١٩): رحلةٌ في ٣٠ يوماً · رحلاتٌ أقدمُ وحدها · لا رحلة — `Literal` في الخلفية لا تعداد. */
export type CampaignActivity = "active" | "dormant" | "never";

/** **إحصاءُ حملة** (البند ١٩) — من سطور التسليم وصندوق الوارد. */
export interface CampaignStats {
  sent: number;
  failed: number;
  skipped_opted_out: number;
  skipped_no_device: number;
  skipped_weekly_cap: number;
  opened: number;
}

export interface Delivery {
  id: string;
  user_id: string;
  status: DeliveryStatus;
  sent_at: string | null;
}

export interface NotificationSetting {
  country_code: CountryCode;
  quiet_hours_start: string;
  quiet_hours_end: string;
  timezone: string;
  /** مسافةُ إشعار «الكبتن يقترب» بالأمتار (§61-ي/١١) — ٢٠٠–٣٠٠٠. */
  approach_notice_meters: number;
  /** **الحدُّ الأسبوعيّ للحملات** (البند ١٩) — ١–١٤ لكلِّ مستخدم في سبعة أيام. */
  weekly_marketing_cap: number;
}

// ------------------------------------------------------------ الكباتن

// **و`deactivated` أُضيفت 2026-09-07**: كانت في الخلفية ولا يعرفها هذا
// الاتحاد، **فكبتنٌ أُلغي تفعيلُه يُرسم `deactivated` على شاشة المشرف**.
export type DriverStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "suspended"
  | "deactivated";

export type DocumentType =
  
  | "driving_license"
  | "national_id"
  | "vehicle_registration"
  /** مهجورٌ: كان صورةَ المركبة الواحدة قبل أن تصير ستّاً مسمّاة (البند ١١). */
  | "vehicle_photo"
  | "vehicle_front"
  | "vehicle_back"
  | "vehicle_side_right"
  | "vehicle_side_left"
  | "vehicle_interior"
  | "vehicle_plate"
  /** الصورةُ الشخصية (البند ٥٢) — **مستندٌ يُراجَع وصورةٌ تُنشر معاً**.
   *  شرطُ اعتمادٍ إلا على سائقةٍ مثبَّتةِ الجنس، وحيث لا صورةَ يُرسم أوّلُ حرفٍ
   *  من الاسم — لا مربعٌ فارغ ولا أيقونةٌ عامة. */
  | "profile_photo"
  // **رخصةُ التاكسي** (SPEC §٩١-ب/٧) — شرطُ منح فئةٍ تشترطها (`required_document`)
  | "taxi_licence";

export type DocumentReviewStatus = "pending" | "approved" | "rejected";

/** قيمتان لا ثلاث، و**الغيابُ `null` لا عضوٌ ثالث**: «غير معروف» ليس جنساً. */
export type Gender = "male" | "female";

export type GenderPreference = "male" | "female" | "any";

export interface AdminDriverRow {
  /** **بجانب كلِّ كابتن** (SPEC §١٩٥): رقمُ المؤسِّس، ونهايةُ اشتراكه، وكم يوماً مجّانيّاً أخذ، ومتى اعتُمد */
  founder_number?: number | null;
  covered_until?: string | null;
  free_days_taken?: number;
  approved_at?: string | null;
  driver_id: string;
  user_id: string;
  name: string;
  phone: string;
  country_code: CountryCode;
  status: DriverStatus;
  /** **كبتنُ تجربة** (SPEC §٦٥-ج) — قراءةٌ وحدَها، وبها تُرسم شارتُه في القائمة والدرج. */
  is_test: boolean;
  phone_verified: boolean;
  rating_avg: string;
  is_online: boolean;
  /** ما قرأه المشرف من الهوية — و`gender_verified` هو ما تقرؤه المطابقة. */
  gender: Gender | null;
  gender_verified: boolean;
  gender_preference: GenderPreference;
  documents_pending: number;
  documents_rejected: number;
  missing_required: DocumentType[];
  /** سقفُ السلفة الخاصُّ به — `null` لا تخصيص، و`"0.000"` منعٌ من السلف. */
  advance_cap_override: string | null;
  /** **فحصُ المركبة** (§61-ط/٥) — موعدٌ يراه الكبتن، ولا يشترطه الاعتماد. */
  inspection_at: string | null;
  inspection_place: string | null;
  inspection_passed_at: string | null;
  /** **«سفير TAXO»** (SPEC §١١١-د/٤) — اشتراكُه دائم. */
  ambassador?: boolean;
  /** **«معتمد دون وثائق»** (البند ١) — للمشرفين وحدَهم، ومعه مهلةُ الرفع. */
  exceptional: boolean;
  documents_deadline_at: string | null;
  // **الأذوناتُ الأساسيّةُ المطفأةُ على هاتفه** (SPEC §١٠٣/٢٨) — `null` لم يُبلَّغ، و`[]` كلُّها مشتعلة
  permissions_off?: string[] | null;
  permissions_reported_at?: string | null;
  /** «آيفون» — يعمل من رابط الآيفون (SPEC §١٩٣) */
  client_kind?: string | null;
  // **إشاراتُ الجهاز** (SPEC §١٠٣ B/17 و25) — المقيسُ وحدَه، ومفتاحٌ غائبٌ «لم يُقس»؛ بلاغٌ لا حجب
  device_signals?: { mock_location?: boolean; rooted?: boolean } | null;
  device_signals_at?: string | null;
  created_at: string;
  /** **مدينةُ العمل** (§١٢٤) — تُعرض وتُعدَّل في الدرج (أعطالُ البند ١٩) */
  city_id?: string | null;
  /** **صفحةُ «الكباتن» الواحدة** (أمرُ ٢٠٢٦-١٢-٠٨، البند ٥) — كلُّ مطلوبٍ بحاله، من الخادم لا من حسابٍ هنا */
  documents?: { doc_type: DocumentType; state: "approved" | "pending" | "rejected" | "missing" }[];
  photo_document_id?: string | null;
  vehicle_label?: string | null;
  vehicle_category?: string | null;
  last_seen_at?: string | null;
  /** **يبثّ موقعه الآن** (أمرُ ١٩/١٢ «الخريطة الواحدة» §١) — و`is_online` بلا `live` = «متّصل بلا بثّ» */
  live?: boolean;
  /** **ساعاتُ الاتصال بالثواني** (§٣) — اليوم · الأسبوع (من السبت) · الشهر، من فترات البثّ (تبدأ من يوم الرفع) */
  online_seconds_today?: number;
  online_seconds_week?: number;
  online_seconds_month?: number;
  /** **قسمُ «الاشتراك» في البطاقة** (أمرُ ١٩/١٢، بطاقةُ الوثائق) — آخرُ اشتراكٍ اشتراه، و`null` لمن لم يشترِ قطّ. عرضٌ وحدَه */
  subscription?: AdminDriverSubscription | null;
}

export interface AdminDriverSubscription {
  plan_name: string;
  status: SubscriptionStatus;
  starts_at: string;
  expires_at: string;
  is_permanent: boolean;
  /** أيامٌ باقيةٌ لفعّالٍ لم ينتهِ — و`null` للدائم أو المنتهي أو الملغى */
  days_left: number | null;
  payment_method: PaymentMethod;
}

/** **خليةُ طلبٍ بنحو كيلومتر** (أمرُ ١٩/١٢ §٤) — مركزُها لا موضعُ راكب */
export interface DemandCell {
  lat: number;
  lng: number;
  requests: number;
  unserved: number;
  city?: string | null;
}

/** **صفحةُ الإحصاءات** (أمرُ ١٩/١٢ §٤) — من الملخّص الساعيّ؛ الساعاتُ بتوقيت الدولة، و`captain_seconds` ثواني اتصال الكباتن */
export interface DemandStats {
  days: number;
  include_test: boolean;
  requests: number;
  completed: number;
  unserved: number;
  captain_seconds: number;
  peak_hour: number | null;
  hours: { hour: number; requests: number; unserved: number; captain_seconds: number; shortage: boolean }[];
  cities: { city_id: string | null; name: string; governorate: string | null; requests: number; completed: number; unserved: number }[];
  areas: DemandCell[];
  since: string | null;
  refreshed_at: string | null;
}

/** أعدادُ ألسنة «الكباتن» (البند ٤) — بمرشّحات القائمة ما عدا اللسان */
export interface DriverTabCounts {
  all: number;
  review: number;
  docs_pending: number;
  docs_missing: number;
  approved: number;
  rejected: number;
  suspended: number;
}

/** مرشّحاتُ «الكباتن» — بيتٌ واحدٌ للقائمة والأعداد و«تذكير الكلّ» */
export type DriverListFilter = {
  /** **الفرزُ الجاهز** (أمرُ المالك ٢٠٢٧-٠١-٠٢، SPEC §١٩٥) */
  preset?: CaptainPreset;
  /** تاريخُ الاعتماد بتوقيت الدولة */
  approved_from?: string;
  approved_to?: string;
  status?: DriverStatus;
  docs?: "pending" | "missing";
  country_code?: CountryCode;
  city_id?: string;
  category?: string;
  signed_up_from?: string;
  signed_up_to?: string;
  gender_verified?: boolean;
  exceptional?: boolean;
  q?: string;
  include_test?: boolean;
};

export interface ReminderSettings {
  country_code: CountryCode;
  enabled: boolean;
  hour: number;
  minute: number;
  max_days: number;
  skip_if_manual: boolean;
  last_run_on: string | null;
  /** حساباتُ التجربة مشمولةٌ حتى هذا اليوم ثم تُستثنى (أمرُ ٠٨/١٢ الثاني) — فارغٌ قبل أوّل تشغيل */
  test_accounts_until?: string | null;
}

/** **نسبةُ النتائج إلى مصدرها** (§١٤١) — أعدادٌ من الخادم لا أسماء */
export interface AttributionCounts {
  signups: number;
  verified_captains: number;
  rides: number;
}

export interface TrackingLink extends AttributionCounts {
  id: string;
  code: string;
  url: string;
  label: string;
  app: "rider" | "captain";
  country_code: CountryCode;
  campaign_id: string | null;
  promo_code_id: string | null;
  created_at: string;
}

export interface Attribution {
  links: TrackingLink[];
  campaigns: (AttributionCounts & {
    id: string;
    title: string;
    status: string;
    audience: string;
    sent_count: number;
    opened: number;
    links: string[];
    rides_after_open: number;
  })[];
  promos: (AttributionCounts & { id: string; code: string; is_active: boolean; riders: number })[];
  referrals: AttributionCounts;
}

export interface ReminderSummary {
  days: number;
  sent_manual: number;
  sent_auto: number;
  drivers_reminded: number;
  completed_after: number;
}

/** **الاعتمادُ الاستثنائيُّ ومتابعةُ الوثائق** (أمرُ المالك ٢٠٢٦-١١-١٠، البند ١) — `GET /admin/drivers/{id}/exceptional`. */
export interface DriverExceptional {
  driver_id: string;
  status: DriverStatus;
  exceptional: boolean;
  approved_at: string | null;
  approved_by_name: string | null;
  reason: string | null;
  deadline_at: string | null;
  reminders_enabled: boolean;
  reminded_at: string | null;
  missing_documents: string[];
  /** **ما لم يُرفع بعد** — فارغٌ و`missing_documents` غيرُ فارغ = رفع كلَّ شيءٍ وينتظر قبولَ المشرف */
  awaiting_upload: string[];
  /** **نهايةُ الاعتماد المؤقّت** — `null` = دائم (أمرُ المالك ٢٠٢٦-١٢-٠٧) */
  expires_at: string | null;
}

/** «قبول جميع الوثائق» (أمرُ المالك الحادي عشر) — المقبولةُ وما بقي بأسمائه وسببه */
export interface AcceptAllResult {
  accepted: DriverDocument[];
  remaining: string[];
}

/** إعداداتُ متابعة الوثائق لكلِّ دولة (البندان ١ و٢). */
export interface DocumentSettings {
  country_code: CountryCode;
  exceptional_deadline_days: number;
  exceptional_reminder_days: number;
  expiry_notice_days: number[];
}

/** **«وثائق تنتهي قريباً»** (البند ٢) — `GET /admin/documents/expiring`. */
export interface ExpiringDocumentRow {
  document_id: string;
  driver_id: string;
  driver_name: string;
  doc_type: DocumentType;
  doc_label: string;
  expires_on: string;
  days_left: number;
  driver_status: DriverStatus;
}

export interface DocumentSettingsInput {
  exceptional_deadline_days: number;
  exceptional_reminder_days: number;
  expiry_notice_days: number[];
}

export interface DriverDocument {
  id: string;
  doc_type: DocumentType;
  content_type: string;
  size_bytes: number;
  review_status: DocumentReviewStatus;
  review_note: string | null;
  /** تاريخُ انتهاء الصلاحية — `null` يعني «لا تاريخَ لهذا النوع» (البند ب). */
  expires_on: string | null;
  /** `driver` أو `admin` — **من كتبه آخِراً**، فلا يُقرأ تصحيحُ المشرف إقراراً. */
  expiry_source: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DriverDocuments {
  documents: DriverDocument[];
  missing_required: DocumentType[];
  /** ما لم يرفعه الكبتنُ بعد — يُذكر للمشرف في تأكيد «قبول جميع الوثائق» */
  awaiting_upload: DocumentType[];
  /** المطلوبُ لهذا الكابتن من إعداد دولته — وما رُفع ولم يكن منه «اختياريّة» في الشبكة */
  required?: DocumentType[];
  /** ما أخفاه المالكُ في دولته (أمرُ ١٢/١٢) */
  hidden?: DocumentType[];
}

// ------------------------------------------------------------ المالية

// **و`card` ثالثتُها في الخلفية** (أُضيفت هنا 2026-09-07).
export type TopupMethod = "cliq" | "cash" | "card";
export type TopupStatus = "pending" | "confirmed" | "rejected";

export interface TopupRequest {
  id: string;
  owner_id: string;
  method: TopupMethod;
  amount: string;
  status: TopupStatus;
  reference: string | null;
  note: string | null;
  transaction_id: string | null;
  processed_at: string | null;
  created_at: string;
}

/** **قناةُ الصرف** — كليك والبنكُ للأردن وليبيا، **وقنواتُ الجزائر** (SPEC §٧٣-هـ المرحلة ٤): CCP وBaridiMob والبنكُ وكاشُ المكتب. */
export type WithdrawalMethod = "cliq" | "bank" | "ccp" | "baridimob" | "cash_office";
export type WithdrawalStatus = "pending" | "approved" | "paid" | "rejected";

export interface Withdrawal {
  id: string;
  driver_id: string;
  /** **صاحبُ الطلب** — مرآةُ `AdminWithdrawalRow.driver` (§٤٧٫١٩).
   *
   * **وكان الجدولُ لا يعرض إنساناً البتّة**: المبلغُ والقناةُ والحالُ
   * والتاريخ. **فالمشرفُ يوافق على صرفِ مالٍ ولا يرى لمن.**
   *
   * **و`driver_id` وحدَه لا يفتح ملفّاً**: لا بابَ يقرأ صفَّ كبتنٍ واحد،
   * فالدرجُ يُفتح بمطابقةٍ **داخل القائمة المرشَّحة** — والاسمُ هو ما
   * يُضيَّق به.
   */
  driver: DriverParty;
  amount: string;
  method: WithdrawalMethod;
  status: WithdrawalStatus;
  reference: string | null;
  note: string | null;
  /** **وجهةُ الصرف مجمَّدةً على الطلب** (الجزائر، SPEC §٧٣-هـ المرحلة ٤) — يُحوَّل إليها لا إلى غيرها */
  payout_account: string | null;
  payout_holder: string | null;
  transaction_id: string | null;
  processed_at: string | null;
  created_at: string;
}

// ------------------------------------------------------------ النزاعات

export type PaymentMethod =
  "cash" | "cliq" | "card" | "wallet" | "promo" | "share" | "commute"
  // **رصيدُ الاشتراك من نقاط الالتزام** (SPEC §١١٤-ب)
  | "subscription_credit";
/** و`voided` (§٦٤-ز): **دفعةٌ بدّل الراكبُ طريقتَها** قبل أن يُقِرّ أو يؤكّد الكبتن — صفٌّ باقٍ لا يشغل مبلغاً، **وليس «فاشلة»**. */
export type PaymentStatus =
  "pending" | "confirmed" | "failed" | "disputed" | "refunded" | "voided";
export type DisputeResolution = "paid" | "unpaid";
/** **من أكّد الدفعة** — و`auto_rule` (§٦٤-ز): قاعدةُ الإتمام الآليِّ للكاش بمعاييرها المجمَّدة، **وللكبتن أن يعترض عليها**. */
export type PaymentConfirmedBy = "driver" | "system" | "admin" | "auto_rule";

// ------------------------------- المدفوعاتُ غيرُ المؤكَّدة (`design/PAYMENTS-UNCONFIRMED.md` §٥، SPEC §٦٤-ز)

/** **حالُ الصفّ في الطابور** — مرآةُ `AdminUnconfirmedState` (`Literal` في `schemas/unconfirmed_payment.py`)، **خمسٌ من ستّ**:
 *  «رحلةٌ لم تُنهَ» تحتاج الإنهاءَ الآليَّ (§٢-٢) ولم يُبنَ. */
export type AdminUnconfirmedState =
  "awaiting_captain" | "awaiting_rider" | "cliq_no_reference" | "disputed" | "auto_confirmed_objected";

/** طرفٌ في الصفّ — **اسمٌ ورقمٌ مقنَّع ومجموعُ معلَّقاته** (§٥)، ومعرّفُه ليُفتح ملفُّه. */
export interface QueueParty {
  user_id: string;
  /** للكبتن وحدَه — `drivers.id` غيرُ `users.id` */
  driver_id: string | null;
  name: string;
  phone_masked: string;
  /** **كلُّ ما ينتظر أحداً على رحلاته** — لا هذا الصفُّ وحدَه */
  pending_count: number;
  /** **حسابُ تجربة** (SPEC §٦٥-ج) — يُرسم شارةً بجانب الاسم، فالحكمُ على دفعة تجربةٍ يُعرف قبل أن يقع */
  is_test: boolean;
}

/** صفٌّ في «المدفوعات غير المؤكدة» — **الأقدمُ أوّلاً**، و`age_minutes` من نهاية الرحلة. */
export interface UnconfirmedQueueRow {
  payment_id: string;
  ride_id: string;
  state: AdminUnconfirmedState;
  completed_at: string | null;
  age_minutes: number;
  amount: string;
  currency: Currency;
  method: PaymentMethod;
  status: PaymentStatus;
  confirmed_by: PaymentConfirmedBy | null;
  confirmed_at: string | null;
  declared_at: string | null;
  cliq_transfer_reference: string | null;
  cliq_reference_at: string | null;
  dispute_reason: string | null;
  disputed_at: string | null;
  objected_at: string | null;
  objection_reason: string | null;
  auto_confirm_criteria: Record<string, unknown> | null;
  rider: QueueParty;
  driver: QueueParty | null;
  driver_reminders: number;
  driver_reminded_at: string | null;
  rider_reminders: number;
  rider_reminded_at: string | null;
  /** **الأثر**: كلُّ تذكيرٍ أُرسل بوقته — مجدولاً كان أو من «أرسل تذكيراً الآن» */
  reminder_trail: { to: "captain" | "rider"; at: string }[];
  /** **في التدفّق** — `false`: صفٌّ سبق المفتاحَ أو جاء من تطبيقٍ قديم، **لا تذكيرَ ولا حجبَ ولا إتمامَ آليَّ عليه** */
  in_flow: boolean;
}

/** ما يردّه فعلٌ في الطابور (`PaymentOut`) — **الحالُ ومن أكّد وحدَهما** يقرؤهما الحوار؛ والصفُّ يُعاد من بابه بعده. */
export interface UnconfirmedActionResult {
  id: string;
  status: PaymentStatus;
  confirmed_by: PaymentConfirmedBy | null;
}

export interface Payment {
  id: string;
  ride_id: string;
  /** **راكبُ الرحلة، لا الدافعُ بالضرورة** (§٤٧٫١٩): الدفعُ المختلط صفّان،
   *  والبطاقةُ قد تكون بطاقةَ غيره. **فالحقلُ يُسمّى بما هو.** */
  rider: Party | null;
  /** **كبتنُ الرحلة** — و`null` واقعةٌ حقيقية: رحلةٌ أُلغيت قبل القبول لا
   *  كبتنَ لها، **ورسمُ إلغائها دفعةٌ بلا كبتن**. */
  driver: DriverParty | null;
  method: PaymentMethod;
  amount: string;
  currency: Currency;
  status: PaymentStatus;
  cliq_alias: string | null;
  cliq_reference: string | null;
  cliq_transfer_reference: string | null;
  cliq_confirmation_expires_at: string | null;
  dispute_reason: string | null;
  disputed_at: string | null;
  resolution: DisputeResolution | null;
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
}

// ------------------------------------------------------------ الإعدادات

/** مرآةُ `FeatureKey` — والعمود نصٌّ في القاعدة، فالنوع حارسُ كتابةٍ لا أكثر. */
export type FeatureKey =
  | "cliq_enabled"
  | "card_enabled"
  | "wallet_enabled"
  | "wallet_transfer_enabled"
  | "otp_verification_enabled"
  | "women_service_enabled"
  | "multi_stop_enabled"
  | "whatsapp_otp_enabled"
  | "email_otp_enabled"
  | "tips_enabled"
  | "promo_codes_enabled"
  | "driver_referrals_enabled"
  | "rider_referrals_enabled"
  | "referred_reward_enabled"
  | "driver_levels_enabled"
  | "scheduled_rides_enabled"
  | "ride_sharing_enabled"
  | "subscription_offers_enabled"
  | "vehicle_skins_enabled"
  | "vehicle_collection_enabled"
  | "vehicle_effects_enabled"
  | "gift_points_enabled"
  | "driver_advances_enabled"
  | "next_instruction_enabled"
  | "eta_enabled"
  | "ride_code_enabled"
  | "ride_for_other_enabled"
  | "airport_enabled"
  | "guaranteed_booking_enabled"
  | "parcel_enabled"
  | "parcel_fetch_enabled"
  | "delivery_enabled"
  | "hourly_enabled"
  | "rider_subscription_enabled"
  | "intercity_enabled"
  | "weekly_cashback_enabled"
  | "work_hours_enabled"
  | "driver_map_nearby_enabled"
  | "voice_order_enabled"
  | "driver_goals_enabled"
  | "price_experiments_enabled"
  | "rider_plans_enabled"
  | "loyalty_enabled"
  // **المدفوعاتُ غيرُ المؤكَّدة** (SPEC §٦٤-ز): المسارُ كلُّه، والإتمامُ الآليُّ للكاش **مفتاحاً ثانياً** يُشعَل بعد أسبوعٍ من الطابور
  | "unconfirmed_payments_enabled"
  | "cash_auto_confirm_enabled"
  // **محادثةُ الرحلة ومكالمتُها** (SPEC §٦٦) — لا تُشعلان قبل نشر «محادثةُ الرحلة ومكالمتُها» في السياستين (يرفضه الخادم)
  | "trip_chat_enabled"
  | "ride_calls_enabled"
  // **أسماءُ الأماكن على الخريطة** (SPEC §٧١-د) — الأسماءُ بالتكبير وأماكنُ المالك فوقها وفي أوّل البحث
  | "map_places_enabled"
  // **نظامُ الدفع الجديد** (SPEC §٧٣-هـ) — طرقُ الدفع صفوفاً لكلِّ دولة وطابورُ الموظّف الماليّ
  | "payment_requests_enabled"
  // **الدفعُ بالبطاقة المصرفية للكبتن** (NOWPayments، أمرُ المالك ٢٠٢٦-١١-١١) — الأردنُ وحدَه، والجزائرُ وليبيا مقفلتان في الخادم
  | "nowpay_card_enabled"
  // **الدفعُ بالبطاقة المصرفية عبر Whop** (أمرُ المالك ٢٠٢٦-١١-١٣) — الأردنُ وحدَه، ومطفأٌ حتى يؤكّد Whop الحساب
  | "whop_card_enabled"
  // **شحنُ محفظة الراكب ودفعُ رحلته بالبطاقة عبر Whop** (٢٠٢٦-١١-١٣) — الأردنُ وحدَه، مطفآن ابتداءً
  | "whop_rider_topup_enabled"
  | "whop_rider_trip_enabled"
  // **الدفعُ بالعملات الرقميّة عبر MoonPay Commerce** (أمرُ المالك ٢٠٢٦-١١-١٤) — الأردنُ وحدَه، ويُطفآن آليّاً عند الخطر
  | "moonpay_driver_enabled"
  | "moonpay_rider_enabled"
  // **اشتراكُ الكبتن الشهريُّ بالبطاقة عبر Polar** (أمرُ المالك ٢٠٢٦-١١-١٤) — الأردنُ وحدَه، مطفأٌ حتى يقبل Polar ويختبر المالك
  | "polar_card_enabled"
  // **«يتحمّل الكبتنُ خصومَ عروض الركّاب في فترته المجّانية»** (أمرُ المالك الحادي عشر ٢٠٢٦-١١-٢٥) — منفصلٌ عن الحملة، مطفأٌ حتى ينشر المالكُ الشروط
  | "launch_captain_bears_discounts"
  // **اشتراكُ الكبتن بالبطاقة عبر Digistore24** (أمرا المالك ٢٠٢٦-١١-٢٣) — الموقعُ ونسخةُ Play بمفتاحين مستقلّين، الأردنُ وحدَه
  | "digistore24_card_enabled"
  | "digistore24_card_play_enabled"
  // **بوّابةُ Freemius الاحتياطيّة** (أمرُ المالك ٢٠٢٦-١١-٢٦) — نسخةُ الموقع وحدَها، وتُختار في «بوابة الدفع بالبطاقة»
  | "freemius_card_enabled"
  // **Dpay** (أمرُ المالك ٢٠٢٦-١١-١٧) — مفتاحٌ لكلِّ استعمال، مطفأةٌ حتى الرخصة وقبول Dpay
  | "dpay_topup_enabled"
  | "dpay_trip_enabled"
  | "dpay_subscription_enabled"
  // **«مزوّد الخرائط» لكلِّ دولةٍ وميزة** (٢٠٢٦-١١-١٥) — مشتعلٌ Google، مطفأ Mapbox؛ والرجوعُ الآليُّ في الخلفية
  | "google_maps_display"
  | "google_places_search"
  | "google_routes"
  // **البحثُ ببياناتٍ مفتوحة** (٢٠٢٦-١١-١٥) — يعمل حيث لا صفّ، والإطفاءُ يعيد البحثَ إلى Mapbox
  | "open_places_search"
  | "open_map_display"
  | "rider_order_sheet_v2"
  | "icons_v2"
  | "places_search_v2"
  | "destination_change_searching"
  | "destination_change_in_ride"
  | "permissions_center"
  | "notification_tones_enabled"
  | "quick_tile"
  | "home_widget"
  | "boot_resume"
  | "app_shortcuts"
  | "haptics"
  | "status_bubble"
  | "native_location"
  | "in_app_update"
  | "in_app_review"
  | "rate_prompt_rider"
  | "rate_prompt_captain"
  | "rich_notifications"
  | "display_accessibility"
  | "native_crash_reports"
  | "bubble_demand_heat"
  | "pickup_wait_timer"
  | "smart_destination"
  | "native_call_ui"
  | "bubble_offer_card"
  | "offer_tts"
  | "screen_secure"
  | "auto_night_keep_awake"
  | "motion_aware_location"
  | "ride_live_notification"
  | "ride_live_tracking"
  | "mock_location_report"
  | "root_report"
  | "volume_emergency"
  | "ride_widget"
  | "weak_network_retry"
  | "sms_autofill"
  | "voice_ride_phrase"
  | "last_ride_mode"
  | "bubble_radial_menu"
  | "bubble_online_toggle"
  | "bubble_today_card"
  | "driver_break"
  | "bubble_busy_area"
  | "bubble_last_ride"
  | "bubble_goal_ring"
  | "bubble_subscription_ring"
  | "bubble_ride_panel"
  | "quick_replies"
  | "bubble_wait_counter"
  | "bubble_road_report"
  | "bubble_sos"
  | "voice_offer_answer"
  | "rider_bubble"
  | "vehicle_inspection"
  | "driver_widgets_plus"
  | "rider_widgets_plus"
  | "home_cars"
  | "widgets_announce"
  // **«عدد أيام» و«سفير TAXO»** (SPEC §١١١-د/٤) و**«شحن ببطاقة TAXO»** (أمرُ المالك ٢٠٢٦-١١-٢١)
  | "subscription_gifts"
  | "taxo_cards_enabled"
  // **«بيعُ الكباتن لبطاقات TAXO»** (أمرُ المالك ٢٠٢٦-١١-٢٣) — لا يُفتح إلا وخصمُ الكباتن مضبوط
  | "taxo_cards_captain_sales"
  | "cross_country_transfer_enabled"
  | "map_open_places"
  | "map_place_suggestions"
  | "map_live_traffic"
  | "map_road_reports"
  | "country_visible"
  // **حارسا المال** (2026-08-23): تجميدُ التسعير وإيقافُ الصرف. غيابُ صفِّهما
  // **يعمل**، وإطفاؤهما يحتاج سبباً مكتوباً — `design/KILL-SWITCHES.md`
  | "pricing_writes_enabled"
  // **نشمي** (أمرُ المالك الخامس ٢٠٢٦-١٢-٢٥) — مفتاحُ السوق ثمّ مفتاحٌ لكلِّ فكرة
  | "nashmi_enabled"
  | "nashmi_arrival_enabled"
  | "nashmi_stickers_enabled"
  | "nashmi_mark_enabled"
  | "nashmi_cards_enabled"
  | "drive_game_rider_enabled"
  | "drive_game_captain_enabled"
  | "withdrawal_payout_enabled";

/** دولةٌ كما تراها اللوحةُ وحدَها — **بحالها لا مصفاةً** (SPEC §24).
 *
 * `GET /config` يحذف منه ما أُطفئ ظهورُه، فاللوحةُ تقرأ من `GET /admin/countries`
 * وترى الأسواقَ كلَّها: من يُجهّز سوقاً قبل فتحه يحتاج أن يراه مطفأً.
 */
export interface CountryRow {
  country_code: CountryCode;
  name: string;
  visible: boolean;
  config: CountryConfig;
}

export interface CountryFeatureFlags {
  country_code: CountryCode;
  flags: Record<string, boolean>;
}

/** `cashless_rides` = ما تمر أمواله عبر المنصة (بطاقة ومحفظة)؛ والكاش وكليك
 * يقبضهما الكبتن مباشرةً (القسم 9). */
export type CommissionAppliesTo = "all_rides" | "cashless_rides";

export interface CommissionSetting {
  /** `null` لدولةٍ بلا صفٍّ بعد — تُعرض بافتراضها وتُكتب أوّلَ حفظ */
  id: string | null;
  country_code: CountryCode;
  commission_enabled: boolean;
  commission_percent: string;
  applies_to: CommissionAppliesTo;
  updated_at: string | null;
}

export interface WalletSetting {
  id: string;
  country_code: CountryCode;
  transfer_daily_limit: string;
  transfer_monthly_limit: string;
  min_withdrawal_amount: string;
  /** يبقى في محفظة الكبتن ولا يُسحب — يخرج عند إلغاء التفعيل (البند ١٣). */
  withdrawal_reserve_amount: string;
  /** **«قيد التحويل»** (SPEC §٧٤-ي): صفرٌ «فوري»، ومن ١ إلى ٣٠ «بعد مدّة» بعدد أيّامها. */
  earnings_hold_days: number;
  /** **خياراتُ الشحن عند الوسيط** (§٧٤-ط/٥) — وفارغةٌ «لا خيارات». */
  topup_choices: string[];
  updated_at: string;
}

/** حافزُ الإحالة per-country (12-ح) — **صفرُ المبلغ «لم يُحدَّد»** فلا يُدفع. */
export interface ReferralSetting {
  country_code: CountryCode;
  /** برنامجٌ واحد: `rider` أو `driver` — والصفُّ **هو** البرنامج. */
  referral_type: string;
  reward_amount: string;
  required_rides: number;
  /** **تُضاف إلى الأساس لا تحلّ محلَّه** — والشاشةُ تقول ذلك بجملةٍ صريحة. */
  female_bonus_amount: string;
  /** `null` = بلا سقف. والصفرُ في هذا المشروع «لم يُحدَّد»، فلا يُستعمل هنا. */
  monthly_cap: number | null;
  /** كوبونُ ترحيب المُحال — **خاصٌّ لا يُكتب باليد**، يُطبَّق آليّاً على أولى
   *  رحلاته. `null` = لا هديةَ للمدعوّ، فلا يُوعَد بها في أيِّ منشور. */
  referred_promo_code_id: string | null;
}

/** إعداداتُ مشاركة الرحلة (12-ي) — النسبةُ مالٌ والثلاثةُ الباقيةُ معايرةٌ.
 *
 * **والأرقامُ نصوصٌ كما تصل**: `NUMERIC` يُسلسَل نصّاً، وتحويلُه إلى `number`
 * هنا تمريرٌ لمالٍ عبر عائم — وهي القاعدةُ التي يقوم عليها `formatMoney` كلُّه.
 */
export interface RideSharingSetting {
  country_code: CountryCode;
  discount_percent: string;
  corridor_km: string;
  max_detour_minutes: number;
  partner_wait_seconds: number;
}

/** مجاميعُ سوقٍ واحد — **من الخلفية**: جمعُ صفحةٍ مقصوصةٍ هنا يكذب بعنوانه. */
/** **«الدعوات»** (أمرُ المالك ٢٠٢٦-١٢-٢٢) — `GET /admin/referrals/captains`. */
export interface CaptainInviteRow {
  rank: number;
  driver_id: string;
  name: string;
  code: string | null;
  city: string | null;
  city_id: string | null;
  /** فتحوا الرابط (فتحاتُ `/i/<الرمز>`) */
  opens: number;
  registered: number;
  first_ride: number;
  points: number;
}

export interface CaptainInvitesBoard {
  country_code: string;
  period: "month" | "all";
  totals: { opens: number; registered: number; first_ride: number; points: number; captains: number };
  rows: CaptainInviteRow[];
}

export interface ReferralSummary {
  country_code: CountryCode;
  total_rewarded: string;
  rewarded_count: number;
  pending_count: number;
}

/** صفٌّ في جدول الإحالات — **حقائقُ لا جملةُ حالة**: النصَّ تبنيه الشاشة. */
export interface AdminReferralRow {
  id: string;
  created_at: string;
  referrer_name: string;
  referrer_phone: string;
  referred_name: string;
  referred_phone: string;
  /** **حسابا تجربة** (SPEC §٦٥-ج) — إحالةٌ يمسّها أحدُهما لا تُدفع أبداً، فتُوسَم كي لا تُقرأ «تنتظر» */
  referrer_is_test: boolean;
  referred_is_test: boolean;
  code_used: string;
  referral_type: string;
  driver_approved: boolean;
  has_subscription: boolean;
  female_verified: boolean;
  rides_done: number;
  rides_required: number;
  qualifies: boolean;
  rewarded: boolean;
  reward_amount: string | null;
  reward_currency: string | null;
  rewarded_at: string | null;
}

export interface PaymentSetting {
  id: string;
  country_code: CountryCode;
  cliq_confirmation_hours: number;
  /** **حسابُ كليك المستقبِل** — و`null` تُخفي القناةَ كلَّها. */
  cliq_alias: string | null;
  /** **صورةُ الباركود** — `null` تعني «لم تُرفع»، والشاشةُ تعمل بدونها. */
  cliq_qr_path: string | null;
  cliq_review_min_minutes: number;
  cliq_review_max_minutes: number;
  /** **سقفُ دَينِ الكبتن** — و`null` تعني «لا سقفَ» لا «صفراً»: صفرٌ يحجب
   *  كلَّ كبتنٍ عليه فلسٌ واحد. */
  driver_debt_ceiling: string | null;
  /** مبالغُ البقشيش (12-و) — **صفرٌ يعني «لم يُضبط»** فتُخفى الميزةُ في التطبيق. */
  tip_preset_small: string;
  tip_preset_medium: string;
  tip_max: string;
  /** **عتباتُ المدفوعات غير المؤكَّدة** (`design/PAYMENTS-UNCONFIRMED.md` §٩، SPEC §٦٤-ز) — أربعةُ مواعيدَ متصاعدةٍ بالدقائق بعد
   *  نهاية الرحلة، ثمّ الإتمامُ الآليُّ وسقفُه، ومهلةُ المرجع، والحدّان، وإطفاءُ الكاش، ونافذةُ الاعتراض. */
  payment_reminder_minutes: number[];
  cash_auto_confirm_hours: number;
  cash_auto_confirm_max_amount: string;
  cliq_reference_minutes: number;
  driver_unconfirmed_block_count: number;
  driver_unconfirmed_block_hours: number;
  rider_unconfirmed_block_minutes: number;
  rider_unpaid_rulings_cash_off: number;
  rider_unpaid_rulings_window_days: number;
  dispute_window_hours: number;
  /** **«طلبٌ بلا معالجةٍ مدّةً طويلة»** (إضافةُ المالك ١٨/١٢، ١) — بعد كم ساعةً يُنبَّه المشرفون الماليّون، ١–١٦٨ */
  finance_stale_hours: number;
  /** **التقريب** (SPEC §٧٠-ج/٢) — مفتاحُه ووحدتُه واتجاهُه، **ولحظةُ آخرِ إشعال** تختمها الخلفيةُ حين ينقلب المفتاح
   *  (`null`: لم يُشعَل قطّ). **والوحدةُ مالٌ بثلاث خانات** (`"0.500"`)، أكبرُ من صفرٍ ولا تتجاوز عشرة. */
  rounding_enabled: boolean;
  rounding_unit: string;
  rounding_mode: RoundingMode;
  rounding_enabled_at: string | null;
  /** **ترتيبُ طرق الدفع في التطبيقين** — وأوّلُها المقترحُ مسبقاً؛ وفارغٌ «كما كان» */
  payment_method_order: PaymentOrderKey[];
  updated_at: string;
}

/** رمزُ خصمٍ كما تراه اللوحة (12-ز) — وثلاثةُ أرقامٍ **محسوبة** لا مراكمة. */
/** عرضُ اشتراكٍ — البند ٥٤. **والنوعُ نصٌّ لا اتحادٌ مغلق**: إضافةُ نوعٍ زمنيٍّ
 *  لاحقاً كودٌ بلا ترحيلة، فاتحادٌ هنا يجعل الواجهةَ ترفض ما تقبله الخلفية. */
export interface SubscriptionOffer {
  id: string;
  country_code: CountryCode;
  name: string;
  discount_type: string;
  discount_value: string;
  max_discount: string | null;
  plan_id: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  audience: "all" | "new_driver" | "lapsed" | "manual";
  lapsed_days: number | null;
  max_uses_per_driver: number;
  /** نسبةُ العمولة التي يمنحها العرض — **`null` لا يمسّها، وصفرٌ يمنح صفراً**. */
  commission_percent: string | null;
  total_budget: string | null;
  created_at: string;
  /** جدولُ التنازل — محسوبٌ في الخلفية (§14) لا مجموعاً في المتصفح. */
  subscriptions_sold: number;
  total_list_price: string;
  total_given_up: string;
  /** كم مرةً خالف المشرفُ المبلغَ المعبَّأ — مقارنةٌ حيّة لا عمودٌ مخزَّن. */
  manual_adjustments: number;
}

export interface OfferGrant {
  id: string;
  offer_id: string;
  driver_id: string;
  driver_name: string | null;
  note: string | null;
  created_at: string;
}

export interface PromoCode {
  id: string;
  code: string;
  country_code: CountryCode;
  discount_type: "percent" | "fixed";
  discount_value: string;
  max_discount: string | null;
  budget_total: string;
  per_user_limit: number;
  total_usage_limit: number | null;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  /** `false` = خاصّ: لا يقبله حقلُ «رمز الخصم»، ويُطبَّق آليّاً حيث رُبط
   *  (كوبونُ ترحيب الإحالة). */
  is_public: boolean;
  /** ما دُفع فعلاً (دفعات `promo` المؤكَّدة). */
  spent: string;
  /** ما دُفع **ومعه ما وُعد به في رحلاتٍ جارية** — وهو ما يُقاس به السقف،
   *  و**قد يتجاوزه**: السقفُ يمنع تطبيقاً جديداً لا رحلةً تحمل الرمز. */
  committed: string;
  used_count: number;
  /** **نوعُ العرض** (SPEC §١١٤-د): رمزٌ يُكتب، أو عرضٌ بلا رمز — افتتاح · أول رحلة · ادعُ صديقك */
  kind: PromoKind;
  /** **من يتحمّل الخصمَ بعد فترة الكبتن المجّانية** — وفيها يتحمّله الكبتنُ إلزاماً */
  bearer_after_free: "company" | "captain";
  /** **نقاطُ التزامٍ إضافيّةٌ للكبتن عن كلِّ رحلةٍ بخصم الافتتاح** */
  points_per_ride: number | null;
}

export type PromoKind = "code" | "launch" | "first_ride" | "invite";

// ------------------------------------------------------------ العقود

export type ProviderKey =
  | "mapbox"
  | "telr"
  | "sms"
  | "whatsapp"
  | "fcm"
  | "firebase_auth"
  | "cliq_acquirer"
  | "payout"
  // **وسيطا الجزائر** (SPEC §٧٣-هـ المرحلة ٣) — لكلِّ دولة، ويُعرضان بطريقتهما في «نظام الدفع»
  | "chargily"
  | "sofizpay"
  // **و`email` في الخلفية ولا يعرفها هذا الاتحاد** (أُضيفت 2026-09-07):
  // صفحةُ العقود تعرض المزوّدين، **ومزوّدٌ لا يعرفه الاتحادُ لا يُرسم**.
  | "email";

export interface ProviderField {
  key: string;
  label: string;
  /** `text` · `secret` · `toggle` — والأخيرُ يُرسم مفتاحاً لا صندوقَ نصّ. */
  kind: "text" | "secret" | "toggle";
  secret: boolean;
  required: boolean;
}

export interface ProviderSpec {
  provider_key: ProviderKey;
  label: string;
  per_country: boolean;
  feature_key: FeatureKey | null;
  fields: ProviderField[];
}

export interface ProviderCredential {
  id: string;
  provider_key: ProviderKey;
  country_code: CountryCode | null;
  is_active: boolean;
  values: Record<string, string | boolean | null>;
  last_tested_at: string | null;
  updated_at: string;
}

export interface ProviderCatalog {
  providers: ProviderSpec[];
  credentials: ProviderCredential[];
}

export interface ProviderTestResult {
  ok: boolean;
  detail: string;
  credential: ProviderCredential;
}

// ------------------------------------------------------------ الإحصاءات

export type StatsPeriod = "today" | "week" | "month";

/** أرقامٌ جاهزة — التجميعُ في الخلفية حصراً (القسم 13/1). */
export interface Overview {
  period: StatsPeriod;
  from_at: string;
  to_at: string;
  completed_rides: number;
  cancelled_rides: number;
  revenue: string;
  online_drivers: number;
  active_rides: number;
  active_subscriptions: number;
  open_disputes: number;
  pending_documents: number;
  pending_withdrawals: number;
  rides_by_hour: number[];
  payment_mix: Record<string, number>;
  /** **الرئيسيّة** (البند ٣، ٢٠٢٦-١٢-٠٧) — كباتنُ ينتظرون المراجعة · طلباتٌ وشكاوى مفتوحة · حساباتٌ وكباتنُ سُجّلوا في المدى */
  pending_review: number;
  open_tickets: number;
  new_accounts: number;
  new_drivers: number;
  /** رحلاتٌ مكتملةٌ منذ البداية (١/١/٢٠٢٧) */
  completed_total: number;
}

// ------------------------------------------------------------ الخريطة الحيّة

/** **مفتاحُ فئة الرحلة** (SPEC §٦٧) — `economy` · `comfort` **أو فئةٌ أضافها المشرف**: الفئةُ صارت بياناً، فالمفتاحُ نصّ. */
export type VehicleCategory = string;

/** **نوعُ الهيكل والوقود** — منسوختان حرفياً من `app/models/enums.py` (`check:enums` يحرسهما). */
export type VehicleBodyType = "sedan" | "hatchback" | "suv" | "minivan" | "van";
export type VehicleFuel = "petrol" | "diesel" | "hybrid" | "electric";

/** **فئةُ رحلةٍ كما تراها اللوحة** (`RideCategoryOut`، صفحة A40). */
export interface RideCategory {
  id: string;
  country_code: CountryCode;
  key: string;
  name: string;
  icon: string;
  description: string | null;
  seats: number;
  sort_order: number;
  is_active: boolean;
  is_builtin: boolean;
  allowed_body_types: VehicleBodyType[];
  allowed_fuels: VehicleFuel[];
  min_year: number | null;
  min_seats: number | null;
  /** **§٩١-ب** — الاسمُ بالفرنسيّة والإنجليزيّة (فارغٌ = العربيّ)، وإرشادُ التعيين، و«الأعلى يأخذ الأدنى». */
  name_fr: string | null;
  name_en: string | null;
  guidance: string | null;
  suggest_models: string[];
  serves_lower: boolean;
  /** **وثيقةٌ يشترطها المنحُ يدوياً** (§٩١-ب/٧، `0139`) — «تاكسي المدينة» ⇐ `taxi_licence`؛ وفارغٌ = لا شرط */
  required_document: DocumentType | null;
}

/** **«الفئات والتسعيرة»** (أمرُ المالك ١٩/١٢) — أسعارُ البطاقة نهاراً وليلاً كما تحفظها الخلفية (نصوصٌ بخاناتها). */
export interface BoardPrices {
  rule_id: string;
  day: Record<string, string | null>;
  night: Record<string, string | null>;
  economy_premium_percent: string | null;
}

/** **صفٌّ في سجلّ الفئة** (`ChangeOut`) — كلُّ تغييرٍ بقيمه قبل وبعد، وهل يُتراجع عنه. */
export interface CategoryChange {
  id: string;
  category_key: string;
  kind: "prices" | "prices_created" | "edited" | "retired" | "restored" | "vehicles" | "created" | "undo";
  summary: string;
  actor_id: string | null;
  actor_name?: string | null;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  moved_count: number;
  undo_of: string | null;
  undone_at: string | null;
  created_at: string;
  undoable: boolean;
}

export interface BoardCategory {
  key: string;
  id: string | null;
  name: string;
  icon: string;
  description: string | null;
  is_builtin: boolean;
  is_active: boolean;
  is_base: boolean;
  sort_order: number;
  prices: BoardPrices | null;
  captains_real: number;
  captains_test: number;
  vehicles_real: number;
  vehicles_test: number;
  suggest_models: string[];
  guidance: string | null;
  last_change: CategoryChange | null;
}

export interface CategoryBoard {
  country_code: CountryCode;
  base_key: string;
  categories: BoardCategory[];
  pending_real: number;
  pending_test: number;
  can_show_test: boolean;
}

/** **أثرُ الإطفاء قبل تأكيده** — كم كابتناً ومركبةً ينتقل، وإلى أين، والسعرُ قبل وبعد. */
export interface RetireImpact {
  action: "retire";
  category_key: string;
  name: string;
  move_to: string | null;
  move_to_name: string | null;
  moves_vehicles: boolean;
  captains_real: number;
  captains_test: number;
  vehicles_real: number;
  vehicles_test: number;
  price_before: BoardPrices | null;
  price_after: BoardPrices | null;
  choices: string[];
}

/** **أثرُ التراجع قبل تأكيده** — ما يعود من مركباتٍ وأسعارٍ وظهور. */
export interface UndoImpact {
  action: "undo";
  change: CategoryChange;
  name: string;
  vehicles_back_real: number;
  vehicles_back_test: number;
  vehicles_skipped: number;
  back_to: string | null;
  back_to_name: string | null;
  price_now: BoardPrices | null;
  prices_back: Record<string, unknown> | null;
  visibility_back: boolean | null;
  needs_prices: boolean | null;
}

/** **مجموعةٌ تنتظر قرار الفئة** — طرازٌ وسنةٌ بعددهما. */
export interface PendingGroup {
  make: string;
  model: string;
  year: number;
  count: number;
  test: number;
  category: string | null;
  suggested: string | null;
  reason: string;
  year_check: boolean;
}

/** **الفئةُ المقترحةُ لمركبة** (`CategorySuggestionOut`، §٩١-ب/٥) — `null` حين لا إرشادَ مكتوب. */
export interface CategorySuggestion {
  suggested: VehicleCategory | null;
  reason: string;
}

/** **صفٌّ في «بحاجة لمراجعة الفئة»** (`CategoryReviewOut`) — فئتُه مؤقّتةٌ تعمل حتى يؤكّدها مشرف. */
export interface CategoryReviewRow {
  driver_id: string;
  driver_name: string | null;
  driver_phone: string;
  driver_status: DriverStatus;
  vehicle_id: string;
  make: string;
  model: string;
  year: number;
  plate_number: string;
  category: VehicleCategory;
  suggested: VehicleCategory | null;
  reason: string;
  /** **«تحقّق من سنة الصنع»** (§١٥٠) — علامةٌ لا تغيير */
  year_check: boolean;
  /** صورةُ المركبة من الأمام — تُفتح بـ`driverDocumentBlob` */
  photo_document_id: string | null;
}

/** **منحُ فئةٍ لكبتنٍ أو نزعُها** (`CategoryAccessOut`). */
export interface CategoryAccess {
  driver_id: string;
  driver_name: string | null;
  driver_phone: string | null;
  granted: boolean;
  reason: string | null;
}

/** مركبةُ كبتن — يقرؤها **قسمُ المركبة في الملفِّ الشخصيّ** (§37).
 *
 * **ولا تُكتب من اللوحة**: هوّيةُ المركبة يكتبها صاحبُها من تطبيقه، وتحريرُها
 * يُسقط اعتمادَه إلى `pending` بقفلٍ مكتوب — **وبابُ لوحةٍ يكتبها طريقٌ ثانٍ
 * إلى ذلك السقوط لا يمرّ بالقفل**.
 */
export interface Vehicle {
  id: string;
  driver_id: string;
  make: string;
  model: string;
  year: number;
  color: string;
  /** **لا تُحوَّل خاناتُه** (§20): يُقارَن حرفاً بحرفٍ بلوحةٍ معدنيةٍ في يد. */
  plate_number: string;
  category: VehicleCategory;
  /** **صفاتٌ يضعها المشرفُ في مراجعة المركبة** (SPEC §٦٧-ج/٥) — تحكم الفئاتِ الجديدةَ وحدَها. */
  body_type: VehicleBodyType | null;
  fuel: VehicleFuel | null;
  seats: number | null;
  /** **أكّد مشرفٌ الفئة؟** (§٩١-ب) — فارغٌ: مؤقّتةٌ تعمل وتنتظر «بحاجة لمراجعة الفئة». */
  category_confirmed_at: string | null;
  created_at: string;
}

export type RideStatus =
  | "requested"
  | "searching"
  | "accepted"
  | "arrived"
  | "in_progress"
  /** وقوفٌ عند محطةٍ وسيطة (المرحلة 12-ب) — رحلةٌ **جارية** لا حالٌ ثالثة. */
  | "at_stop"
  | "completed"
  | "cancelled_by_rider"
  | "cancelled_by_driver"
  | "no_driver_found";

/** كبتنٌ **بهويته** — الشكلُ الوحيد في المنصة الذي يقرن اسماً بموقع.
 *
 * ولا يُعاد استعماله لأي خريطةٍ أخرى: خريطة الراكب مجهَّلةٌ بحكم القسم 10،
 * ومصدرُها `NearbyDriver` في تطبيقه بحقولٍ مختلفةٍ عمداً.
 */
export interface LiveDriver {
  driver_id: string;
  name: string;
  phone: string;
  lat: number;
  lng: number;
  heading: number | null;
  vehicle_category: VehicleCategory;
  plate_number: string | null;
  on_ride: boolean;
  ride_id: string | null;
  /** **ثلاثُ حالاتٍ لا اثنتان** — و«شاحبٌ» يعني بثّاً توقّف ولمّا ينقضِ
   * مفتاحُ حضوره. تُحسب في الخلفية لا هنا: لوحةٌ تحسبها بنفسها تفترق عن
   * الخلفية أولَ ما يتغيّر عمرُ الحضور، ولا شيءَ يفشل. */
  /** `silent`: صمت هاتفُه ولم يوقف بيده — باهتٌ على الخريطة ساعةً، **ولا يُعدّ** في «متّصلون الآن» (أمرُ المالك ١/١/٢٠٢٧) */
  state: "available" | "to_pickup" | "on_ride" | "stale" | "silent";
  /** ثوانٍ منذ آخر بثّ — و`null` تعني أن الختمَ غيرُ موجود (بثٌّ قديمٌ قبل
   * إضافة الختم)، فتُقرأ «غيرُ معلوم» لا «الآن». */
  seconds_since_update: number | null;
  /** **حسابُ تجربة** (SPEC §٧٦-ل) — يُرسم موسوماً، **ولا يُعدّ** في «متصلون» و«متفرّغون»: فرقمُ الخريطة = «متصلٌ الآن» في النظرة العامّة. */
  is_test: boolean;
  /** «الصنع الطراز · اللون» لبطاقة اللمس (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/١) — غائبٌ من خادمٍ أقدم */
  vehicle?: string | null;
}

/** **طلبٌ ينتظر أو رحلةٌ جارية** (الأمرُ الثالث/١) — نقطةُ الالتقاط وخطٌّ إلى الوجهة، **بلا اسمٍ ولا عنوانٍ نصّيٍّ للراكب**. */
export interface LiveActiveRide {
  ride_id: string;
  status: RideStatus;
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  driver_id: string | null;
  created_at: string;
  is_test: boolean;
}

/** **العدّاد** — من الخادم، والتجربةُ لا تُعدّ */
export interface LiveCounts {
  online_drivers: number;
  active_rides: number;
  waiting_requests: number;
}

export type LiveHeatLayer = "requests" | "presence";
export type LiveHeatPeriod = "hour" | "today" | "week";

/** **خليةُ الحرارة** (الأمرُ الثالث/٢) — مركزُ خليةٍ بنحو كيلومتر ووزنُها؛ و`unserved` لطبقة الطلبات */
export interface LiveHeatCell {
  lat: number;
  lng: number;
  weight: number;
  unserved: number;
}

export interface LivePendingRide {
  ride_id: string;
  lat: number;
  lng: number;
  status: RideStatus;
  created_at: string;
  /** **طلبُ راكبِ تجربة** (SPEC §٧٦-ل) — يُرسم موسوماً، ولا يُعدّ في «بانتظار سائق». */
  is_test: boolean;
}

/** **دقّةُ وقت الوصول** (البند ١٢) — المتوقَّعُ مقابل الفعليّ؛ كلُّ رقمٍ من الخلفية. */
export interface EtaAccuracy {
  samples: number;
  mean_abs_error_min: number | null;
  within_two_min_percent: number | null;
  /** موجبٌ = يصل الكبتنُ متأخّراً عمّا قيل */
  bias_min: number | null;
  raw_mean_abs_error_min: number | null;
  by_hour: { hour: number; samples: number; mean_abs_error_min: number }[];
}

/** **خليةُ خريطة الطلب** (البند ١٨) — نحو كيلومتر، آخرَ نصف ساعة؛ ومركزُ الخلية لا موضعُ راكب. */
export interface AdminHeatCell {
  lat: number;
  lng: number;
  requests: number;
  /** ما انتهى «لم يُعثر على سائق» أو يبحث منذ أكثر من ثلاث دقائق — **المناطقُ غيرُ المغطّاة** */
  unserved: number;
}

export interface LiveMap {
  drivers: LiveDriver[];
  pending_rides: LivePendingRide[];
  /** غائبان من خادمٍ أقدم — فتُرسم الطلباتُ المنتظرةُ وحدَها ويُعدّ من القوائم */
  active_rides?: LiveActiveRide[];
  counts?: LiveCounts | null;
}

/** موضعُ كبتنٍ بعينه الآن — و**غيابُ الكائن صمتٌ لا موضعٌ عند الصفر**. */
export interface DriverLivePosition {
  lat: number;
  lng: number;
  /** ثوانٍ منذ آخر بثّ — و`null` ختمٌ غيرُ موجود، **لا «الآن»**. */
  seconds_since_update: number | null;
  /** **تُحسب في الخلفية** من عمر مفتاح الحضور — لا تُقارن هنا بعتبةٍ محلية. */
  stale: boolean;
}

/** الرحلةُ الجارية للكبتن ومسارُها وموضعُه — البند ٦ (§39٫٦).
 *
 * **وأضيقُ من `AdminRideDetail` بقصد**: بابُها يقرن هويةً بموقع، فلا يحمل
 * اسمَ راكبٍ ولا رقمَه ولا مالاً. **و`null` من الباب تعني لا رحلةَ جارية**،
 * فيصمت القسم.
 */
export interface DriverLiveRide {
  ride_id: string;
  status: RideStatus;
  pickup_lat: number;
  pickup_lng: number;
  pickup_address: string | null;
  dropoff_lat: number;
  dropoff_lng: number;
  dropoff_address: string | null;
  accepted_at: string | null;
  started_at: string | null;
  route: RidePoint[];
  /** المسارُ الطويل يُقصّ — والقصُّ يُقال. */
  route_truncated: boolean;
  position: DriverLivePosition | null;
}

// ------------------------------------------------------------ طرفٌ إنسانٌ في صفّ

/** مرآةُ `schemas/party.py::PartyOut` — **وليست خاصّةً بالرحلات**.
 *
 * **كان اسمُها `RideParty`** حتى ٢٠٢٦-٠٩-٠٤: صار يستعملها صفُّ الدفعة وصفُّ
 * طلب الصرف، **واسمٌ يبدأ بـ`Ride` على صفِّ طلبِ صرفٍ يُقرأ خطأً**. وهي
 * تسميةٌ واحدةٌ في الطرفين، لا اسمٌ هنا وآخرُ هناك.
 */
export interface Party {
  user_id: string;
  name: string;
  phone: string;
  /** **حسابُ تجربة** (SPEC §٦٥-ج) — الرحلاتُ والمدفوعاتُ والنزاعاتُ وطلباتُ الصرف ترسمه شارةً من هذا البيت الواحد */
  is_test: boolean;
}

/** كبتنٌ — **ومعه `drivers.id`**، وهو ما يفتح به الدرجُ ملفَّه.
 *
 * **و`plate_number` اختياريٌّ بقصد**: صفُّ الرحلة يحمل اللوحةَ، وصفُّ الصرف
 * وصفُّ الدفعة لا يعرضانها — **ولا تُحسب قيمةٌ لا يقرؤها أحد**.
 */
export interface DriverParty extends Party {
  driver_id: string;
  plate_number: string | null;
}

/** صفٌّ في سجل الرحلات — وحالُ الدفع **مجموعٌ في الخلفية**.
 *
 * `payment_methods` قائمةٌ لا قيمة: الدفعُ المختلط صفّان على رحلةٍ واحدة
 * (محفظة + كاش)، فقناةٌ واحدة تخفي نصف الواقعة.
 */
export interface AdminRideRow {
  id: string;
  status: RideStatus;
  country_code: CountryCode;
  vehicle_category: VehicleCategory;
  currency: Currency;
  rider: Party;
  driver: DriverParty | null;
  pickup_address: string | null;
  dropoff_address: string | null;
  distance_km: string;
  actual_distance_km: string | null;
  estimated_fare: string;
  /** **«تفاوض»** (SPEC §٩٢-ج) — ما اتّفق عليه الطرفان (وهو المقدَّرةُ نفسُها بعد القبول)، و`null` بلا تفاوض */
  negotiated_fare: string | null;
  final_fare: string | null;
  cancellation_fee: string | null;
  payment_methods: PaymentMethod[];
  paid_amount: string;
  settlement: SettlementState;
  has_open_dispute: boolean;
  created_at: string;
  completed_at: string | null;
  cancelled_at: string | null;
  /** **لماذا لم يجد كابتناً** (أمرُ المالك ١/١/٢٠٢٧) — `null` لما وجد، ولما سبق هذا القياس */
  search_reason?: "far" | "declined" | "no_answer" | "old_app" | null;
  search_offered?: number | null;
  search_nearest_km?: number | null;
  /** **رحلةُ تجربة** — لا تصل إلا بمفتاح المالك «إظهار الرحلات التجريبية» */
  is_test?: boolean;
}

export interface RidePayment {
  id: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: string;
  dispute_reason: string | null;
  resolution: DisputeResolution | null;
  created_at: string;
}

export type RatingRaterType = "rider" | "driver";

export interface RideRating {
  rater_type: RatingRaterType;
  stars: number;
  comment: string | null;
  created_at: string;
}

/** نقطةٌ من المسار الفعلي — و`created_at` هو زمنُها (لا عمود `recorded_at`). */
/** **الكابتنُ لحظةَ القبول** (`captain_lat_at_accept` وأخواتها) — المسافةُ نصٌّ بخانةٍ والدقائقُ عدد */
export interface CaptainAtAccept {
  lat: number;
  lng: number;
  km: string | null;
  minutes: number | null;
}

export interface RidePoint {
  lat: number;
  lng: number;
  created_at: string;
}

/** سببُ الإلغاء المصنَّف — مرآةُ `CancelReasonCode`. و`parcel_refused` **رفضُ الكبتن الطردَ عند الاستلام** (§٦٣-ج/٤): بلا مالٍ
 *  على أحد، ويُقرأ نصُّه في `cancelled_reason` كما كتبته الخلفية. */
export type CancelReasonCode = "gender_mismatch" | "other" | "parcel_refused" | "rider_no_show";

/** محطةٌ وسيطة كما ينشرها بابُ اللوحة — **مرآةُ `RideStopOut` بحرفها**،
 *  ومصدرُها البانِي نفسُه الذي يقرؤه التطبيقان (`schemas/ride.stops_of`). */
export interface AdminRideStop {
  id: string;
  sequence: number;
  lat: number;
  lng: number;
  address: string | null;
  arrived_at: string | null;
  resumed_at: string | null;
  waited_minutes: string;
  waiting_charge: string;
  over_max_wait: boolean;
}

export interface AdminRideDetail extends AdminRideRow {
  pickup_lat: number;
  pickup_lng: number;
  dropoff_lat: number;
  dropoff_lng: number;
  duration_min: string;
  commission_percent_at_ride: string;
  /** ما وقف الكبتنُ لأجله — ثالثُ ما يفسّر الفرقَ بين المقدَّر والنهائيّ. */
  stops_count: number;
  stop_fee: string;
  stops_charge: string;
  waiting_charge: string;
  pause_charge: string;
  /** **فرقُ التقريب من سجلّه** (SPEC §٧٠-ج/٣ و٤) — سطرُ «تقريب» في الأجرة النهائية، موجبٌ أو سالب. **و`null` بلا صفّ** (سوقٌ
   *  مطفأ، أو فرقٌ صفريّ، أو رحلةٌ لم تنتهِ). يُقرأ ولا يُحسب من «النهائيّة − المقدَّرة» (§١٤). */
  rounding_amount: string | null;
  /** صفوفُ المحطات — **لا عددُها وحدَه**. بغيرها يفصل المشرفُ في نزاع
   *  انتظارٍ وهو يرى المجموع ولا يرى عند أيِّ محطةٍ وقف ولا كم. */
  stops: AdminRideStop[];
  gender_preference: GenderPreference;
  cancelled_reason: string | null;
  cancel_reason_code: CancelReasonCode | null;
  accepted_at: string | null;
  arrived_at: string | null;
  started_at: string | null;
  payments: RidePayment[];
  ratings: RideRating[];
  route: RidePoint[];
  /** المسارُ الطويل يُقصّ — والقصُّ يُقال، فدليلٌ ناقصٌ يُقرأ كاملاً يكذب. */
  route_truncated: boolean;
  /** أين كان الكابتنُ لحظةَ قبل وبُعدُه بالطريق — `null` لما قُبل قبل تسجيله */
  captain_at_accept: CaptainAtAccept | null;
}

// ------------------------------------------------------------ المحافظ

export type WalletOwnerType = "rider" | "driver";

export type WalletTransactionType =
  | "topup"
  | "ride_payment"
  | "ride_earning"
  | "commission"
  | "transfer_in"
  | "transfer_out"
  | "withdrawal"
  | "refund"
  | "subscription_payment"
  | "adjustment"
  // **الثمانيةُ أُضيفت 2026-09-07** بعد أن قِيس أن **٢٣ صفّاً من ١١٥ (٢٠٪)
  // في دفتر التطوير تُرسم بمفتاحها الإنجليزيّ** على شاشة المشرف.
  //
  // **ولم يمسكها `check:enums`**: كان يسأل «أثمّة قيمةٌ مخترعة؟» — والعشرةُ
  // كلُّها في تعداد الخلفية — **ولا يسأل «أينقص عضو؟»**. وهو حدٌّ مكتوبٌ في
  // `GUARDS.md`، **وثمنُه ظهر على شاشةٍ يقرؤها إنسان**.
  | "tip"
  | "tip_payment"
  | "skin_purchase"
  | "referral_bonus"
  | "advance"
  | "advance_repayment"
  | "cancellation_fee"
  | "cancellation_compensation"
  // **الحجزُ المضمون** (§٦٣-ج/٣): رسمٌ يُحفظ من الراكب ثمّ يصل الكبتنَ أو يُردّ، وغرامةُ الاعتذار وتعويضُها
  | "guarantee_hold"
  | "guarantee_fee"
  | "guarantee_refund"
  | "guarantee_penalty"
  | "guarantee_compensation"
  // **المشوارُ الثابت** (§٦٣-ج/٦): مقدَّمُ الراكب يحفظه TAXO، وما لم يُستعمل يعود رصيداً، وحافزُ الكبتن المعتمد من TAXO
  | "commute_prepay"
  | "commute_credit"
  | "commute_incentive"
  // **بين المدن** (§٦٣-ج/٧): مقعدُ الراكب يحفظه TAXO، ويُردّ كاملاً أو يصل الكبتنَ أجرةً عند الإنهاء وعليه العمولة
  | "intercity_hold"
  | "intercity_refund"
  | "intercity_earning"
  // **الاسترداد الأسبوعي** (§٦٣-ج/٨) — دائنٌ للراكب **من TAXO** بلا مدين، لا يُخصم من كبتن
  | "cashback"
  | "goal_reward"
  | "loyalty_reward"
  | "rider_plan_payment"
  // **التقريب** (§٧٠-ج/٦) — زائدُ «سدّد كلَّه» (الدَّينُ بكليك أو السلفة) يعود إلى محفظة الكبتن قيداً صريحاً، **ومعه صفٌّ في سجلّ
  // التقريب** (`money_roundings`). دائنٌ بلا مدينٍ يقابله في الدفتر: ما دُفع زائداً خارجَ المحفظة يعود إليها
  | "rounding"
  // **بطاقةُ TAXO** (§٧٣-هـ المرحلة ٢) — شحنٌ برمز بطاقةٍ مطبوعة، دائنٌ يُقرأ «شحن ببطاقة TAXO»
  | "taxo_card"
  | "cross_transfer_out"
  | "cross_transfer_in"
  | "cross_transfer_fee"
  // **ثمنُ بطاقات TAXO يشتريها الكبتنُ ليبيعها** (الترحيلة `0189`) — مدينٌ من محفظة الكبتن
  | "card_purchase"
  // **حصّةُ الكبتن من خصم عرض راكب** (SPEC §١١٤-د)
  | "rider_offer_share"
  | "savings_freeze"
  | "savings_release"
  | "package_purchase"
  | "package_refund";

/** الرصيد **مجموعُ الدفتر** لا عمودٌ — لا كاش له في الواجهة كذلك. */
export interface Wallet {
  owner_id: string;
  owner_type: WalletOwnerType;
  balance: string;
  currency: Currency;
  frozen: boolean;
}

export interface WalletTransaction {
  id: string;
  type: WalletTransactionType;
  amount: string;
  balance_after: string;
  ride_id: string | null;
  reference: string | null;
  created_at: string;
}

// ------------------------------------------------------ الاشتراكات والباقات

export type SubscriptionDurationType = "daily" | "weekly" | "monthly";

/** حالتان لا ثالثة: لا `pending` — الصفُّ لا يُنشأ قبل وصول ماله. */
/** **و`cancelled` أُضيفت 2026-09-02** (البند ٢، §38) — ولا تُدمج في `expired`:
 *  تلك «انقضى وقتُه»، وهذه «أوقفناه ورددنا مالَه». */
export type SubscriptionStatus = "active" | "expired" | "cancelled";

/** صفٌّ سيُلغى، وما يُردّ عنه — **يُقرأ قبل الضغط** (§38). */
export interface CancellationLine {
  subscription_id: string;
  plan_name: string;
  starts_at: string;
  expires_at: string;
  amount_paid: string;
  refund: string;
  /** **أبدأ بعد؟** — الجاري يُردّ بالتناسب، والقادمُ كاملاً بلا تناسب. */
  started: boolean;
}

/** ما سيقع لو ضُغط زرُّ الإلغاء — **وبيتُ حسبته واحدٌ مع الفعل**، فلا رقمَ
 *  في ورقة التأكيد يخالف ما يقع. */
export interface CancellationPlan {
  cancelled_count: number;
  total_refund: string;
  currency: string;
  lines: CancellationLine[];
}

export interface SubscriptionPlan {
  id: string;
  country_code: CountryCode;
  name: string;
  duration_type: SubscriptionDurationType;
  price: string;
  currency: Currency;
  is_active: boolean;
  updated_at: string;
}

export interface Subscription {
  id: string;
  driver_id: string;
  plan_id: string;
  plan_name: string;
  duration_type: SubscriptionDurationType;
  country_code: CountryCode;
  currency: Currency;
  starts_at: string;
  expires_at: string;
  amount_paid: string;
  payment_method: PaymentMethod;
  status: SubscriptionStatus;
  transaction_id: string | null;
  reference: string | null;
  created_at: string;
  /** **«عدد أيام»** (SPEC §١١١-د/٤) — `null` لمدّة الباقة. */
  custom_days?: number | null;
  /** **«سفير TAXO»** — دائمٌ لا ينتهي. */
  is_permanent?: boolean;
}

/** ورقةُ التأكيد قبل «تسجيل اشتراك» — من الخلفية، والمقترَحُ تلميحٌ لا يُفرض (`null` للدائم). */
export interface SubscriptionPreview {
  starts_at: string;
  expires_at: string;
  suggested_amount: string | null;
  currency: Currency;
  permanent_exists: boolean;
}

/** صفٌّ في «السفراء والمميّزون» — الدائمُ الساري و«عدد أيام» لم ينقضِ. */
export interface GiftRow {
  subscription_id: string;
  driver_id: string;
  name: string;
  phone: string | null;
  country_code: CountryCode;
  is_permanent: boolean;
  custom_days: number | null;
  plan_name: string;
  starts_at: string;
  expires_at: string;
  amount_paid: string;
  currency: Currency;
  payment_method: PaymentMethod;
  reference: string | null;
  created_at: string;
  /** ما يعود إلى محفظته إن نُزع — من بيت حسبة الإلغاء نفسِه. */
  revoke_refund: string;
}

export interface AmbassadorRevoked {
  subscription_id: string;
  refund: string;
  currency: string;
}

// ------------------------------------------------------------ التسعيرة

export interface PricingRule {
  id: string;
  country_code: CountryCode;
  vehicle_category: VehicleCategory;
  base_fare: string;
  price_per_km: string;
  price_per_min: string;
  minimum_fare: string;
  cancellation_fee: string;
  /** حقولُ المحطات الوسيطة (المرحلة 12-ب) — صفرٌ يعني «بلا رسم»، وصفرُ
   * السقف يعني **لا سقف** لا «سقفٌ مقداره صفر». */
  stop_fee: string;
  stop_free_minutes: number;
  stop_price_per_min: string;
  stop_max_wait_minutes: number;
  /** الوقفةُ غير المخطَّطة وانتظارُ الوصول (§5.10-ب) — **قيمةُ الدقيقة واحدةٌ
   *  للحالتين**: دقيقةُ الكبتن الواقف تساوي دقيقتَه الواقفة. */
  pause_price_per_min: string;
  arrival_free_minutes: number;
  pause_max_minutes: number;
  /** **الأسعارُ الليليّة بأرقامها** (ترحيلة ٠٢٣٠، تعرفةُ الهيئة في الأردن) — `null` = لا ليل، والرقمُ الفارغ يبقى رقمَ النهار. */
  night_start: string | null;
  night_end: string | null;
  night_base_fare: string | null;
  night_price_per_km: string | null;
  night_price_per_min: string | null;
  night_minimum_fare: string | null;
  night_wait_price_per_min: string | null;
  /** «أغلى من الاقتصادي بنسبة ٪» (ترحيلة ٠٢٣١) — `null` = الفئةُ بأرقامها */
  economy_premium_percent: string | null;
  updated_at: string;
}

/** **مثالُ أجرةٍ من الخلفية** (`POST /admin/settings/pricing/example`) — بدوالّ الرحلة الحقيقيّة، **فاللوحةُ ترسم ولا تحسب** (§14). */
export interface PricingExample {
  currency: Currency;
  fare: string;
  minimum_fare_applied: boolean;
  /** `base` · `distance` · `time` · `stops` · `minimum` — و`quantity` لتسمية السطر وحدَها */
  lines: { kind: string; amount: string; quantity: string | null }[];
  waiting_charge: string;
  pause_charge: string;
  arrival_charge: string;
  total: string;
  rounding_enabled: boolean;
  payable: string;
}

/** **خاناتُ العرض وخاناتُ المال معاً** (SPEC §٧٣-ج/٧) — الأولى تُضبط، والثانيةُ حدُّها الأدنى. */
/** **تقريبُ الأسعار وعرضُها** (أمرُ المالك ٢٠٢٦-١١-١٩) — `GET/PUT /admin/settings/fare-rounding/{country}` */
export type RoundingModeKey = "nearest" | "up" | "down";

export interface FareRoundingInput {
  decimals: number;
  /** `null` = بلا تقريب */
  step: string | null;
  mode: RoundingModeKey;
  on_estimate: boolean;
  on_final: boolean;
  on_negotiation: boolean;
  on_cancellation: boolean;
  /** **الصحيحُ بلا كسور** (أمرُ المالك ٢٠٢٦-١١-١٩): «8 د.ل» لا «8.000 د.ل» — عرضٌ وحدَه */
  trim_whole: boolean;
}

export interface FareRounding extends FareRoundingInput {
  country_code: CountryCode;
  currency: string;
  currency_decimals: number;
}

export interface FareRoundingSample {
  distance_km: string;
  duration_min: string;
  precise: string;
  before: string;
  after: string;
  before_text: string;
  after_text: string;
}

export interface FareRoundingPreview {
  fit_error: string | null;
  vehicle_category: string | null;
  amount: { amount: string; after: string; after_text: string } | null;
  samples: FareRoundingSample[];
}

export interface DisplayDecimals {
  country_code: CountryCode;
  display_decimals: number;
  currency_decimals: number;
}

// ------------------------------------------------------------ التقارير

export interface DayRevenue {
  day: string;
  revenue: string;
  rides: number;
  /** **نسبةُ اليوم من أعلى يومٍ (0–1)** — ارتفاعُ العمود، محسوبةً في الخلفية (§14، §٦٢-ب/٥٢) لا بقسمة الإيراد هنا. */
  peak_share: string;
}

export interface TopDriver {
  driver_id: string;
  name: string;
  completed_rides: number;
  revenue: string;
  rating_avg: string;
}

export interface PlanSales {
  plan_id: string;
  plan_name: string;
  sold: number;
  revenue: string;
}

/** النِسَبُ والمتوسطاتُ تصل **محسوبة** — قسمةُ رقمين مسقوفَين في الواجهة
 * تعطي متوسط الصفحة لا متوسط الفترة. */
export interface Reports {
  period: StatsPeriod;
  from_at: string;
  to_at: string;
  currency: Currency;
  revenue_by_day: DayRevenue[];
  avg_ride_fare: string;
  cancellation_rate: string;
  active_drivers: number;
  subscriptions_sold: number;
  subscription_revenue: string;
  sales_by_plan: PlanSales[];
  top_drivers: TopDriver[];
}

// ------------------------------------------------------------ سجل التدقيق

/** و`read` هي القراءةُ الوحيدة المسجَّلة في المشروع: فتحُ الخريطة الحيّة.
 *
 * والتعليقُ **فوق** الاتحاد لا بين أعضائه: `check:enums` يطابق اتحاداً من
 * سلاسلَ وأنابيبَ فقط، فتعليقٌ في وسطه يجعل النمط لا يطابق — فيمر الاتحادُ
 * بلا فحصٍ والبناءُ أخضر. حارسٌ يُتخطّى بصمتٍ أسوأ من حارسٍ يرفض.
 */
export type AuditAction =
  | "create"
  | "update"
  | "delete"
  | "activate"
  | "deactivate"
  | "read";

export interface AuditLog {
  id: string;
  actor_id: string | null;
  /** يذهب بحذف الحساب ويبقى `actor_id` — الأثرُ يبقى والاسمُ يضيع. */
  actor_name: string | null;
  action: AuditAction;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

/** طلبُ إلغاء تفعيل حساب كبتن (البند ١٣). */
/** **حسابٌ في مهلة الحذف** (SPEC §59) — وموعدُ تجهيله وسببُ تأجيله إن حلّ ولم يقع. */
export interface PendingDeletionRow {
  id: string;
  name: string;
  phone: string | null;
  deletion_requested_at: string;
  deletion_due_at: string;
  deletion_deferred_reason: string | null;
  deletion_deferred_at: string | null;
}

export interface DeactivationRequestRow {
  id: string;
  /** **صاحبُ الحساب لا الكبتن** (الترحيلة `0075`): صار البابُ واحداً للدورين،
   *  **فالقائمةُ تشمل الركّابَ أيضاً** — ومسارٌ يقول «drivers» كان يُقرأ
   *  قائمةً لا تشملهم، فيُبتّ في نصفها ويُنسى نصفُها. */
  user_id: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  reason: string | null;
  review_note: string | null;
  resolved_at: string | null;
  created_at: string;
}

/** سلفةُ كبتنٍ كما تراها اللوحة (البند ١٥). */
export interface AdvanceRow {
  id: string;
  driver_id: string;
  /** **صاحبُها بالاسم والرقم لا بمعرِّفه** (أُضيفا 2026-09-02): كان العمودُ
   *  المعنونُ «الكبتن» يعرض ثماني خاناتٍ من UUID، **ومشرفٌ يقرأ `3f2a91b8`
   *  لا يعرف من هو** فيفتح قائمةً أخرى ليترجمه. وينشرهما `AdminDebtOut`
   *  أصلاً — وبابان ينشران الشيءَ نفسَه ويفترقان هو الشكلُ الثامن. */
  driver_name: string;
  driver_phone: string | null;
  amount: string;
  currency: string;
  status: "outstanding" | "repaid" | "written_off";
  due_at: string;
  settled_at: string | null;
  created_at: string;
  /** **مطروحٌ في الخلفية** لا في المتصفح: جمعُ صفحةٍ مسقوفةٍ رقمٌ يخالف القاعدة. */
  remaining: string;
  overdue: boolean;
}

/** سياسةُ السلف لدولة (البند ١٥) — **ولا حقلَ لقيمة السلفة**: أساسُ السقف
 *  سعرُ الخطة اليومية نفسُه، ورقمٌ ثانٍ له يتقادم يومَ تتغيّر الأسعار. */
export interface AdvanceSetting {
  country_code: CountryCode;
  deduction_percent: number;
  min_kept_amount: string;
  term_days: number;
  min_completed_rides: number;
  min_rating: string;
  growth_percent_per_repaid: number;
  max_multiplier_percent: number;
}

/** **«رسوم الإلغاء» لدولةٍ واحدة** (أمرُ المالك ٣١/١٢، `CancellationFeesOut`) — المفتاحُ والمبالغُ والاستثناءاتُ والحالُ الآن. */
export interface CancellationFees {
  country_code: CountryCode;
  currency: Currency;
  enabled: boolean;
  state: string;
  amounts: { category: string; name: string; amount: string }[];
  hourly_minutes: number;
  exempt_within_meters: number;
  exempt_when_location_unknown: boolean;
  block_after_unpaid: number;
  carrier_grace_hours: number;
  unpaid_after_days: number;
  unpaid_outcome: UnpaidCancellationOutcome;
  changed_by: string | null;
  changed_at: string | null;
}

export type CancellationFeesUpdate = Partial<
  Omit<CancellationFees, "country_code" | "currency" | "state" | "amounts" | "changed_by" | "changed_at"> & { amounts: Record<string, string> }
>;

/** **إعداداتُ الخدمات الجديدة لسوقٍ واحد** (§٦٣، `ServiceSettingOut`) — والحجزُ المضمونُ أوّلُها.
 *
 * **سوقٌ بلا صفٍّ يُنشر بافتراضاته** (الرسمُ صفر) فلا تُخفي اللوحةُ سوقاً لم يُضبط، **والصفُّ يُكتب بأوّل حفظ**. **وكلُّ ما
 * هنا يحكم ما يأتي لا ما وقع**: رسمُ الضمان مجمَّدٌ على الحجز لحظةَ طلبه. */
export interface ServiceSetting {
  country_code: CountryCode;
  /** **رسمُ الضمان** — نصٌّ بثلاث خاناتٍ كأيِّ مال (`NUMERIC(12,3)`)، **وصفرٌ يُخفي الخدمة** ولو اشتعل مفتاحُها. */
  guarantee_fee: string;
  /** تأخّرُ الكبتن عن الموعد الذي يردّ الرسمَ ويجعل إلغاءَ الراكب مجّانياً (١–١٢٠). */
  guarantee_late_minutes: number;
  /** قبل الموعد بكم يُسأل «هل أنت في الطريق؟» ويُفتح التأكيد (١٥–٢٤٠). */
  guarantee_confirm_minutes: number;
  /** مهلةُ الجواب قبل أن يُسحب منه بلا عقوبة (١–٦٠). */
  guarantee_confirm_window_minutes: number;
  /** قبل الموعد بكم ساعةً يظهر في «عروضٌ تنتظرك» (١–٧٢). */
  guarantee_offer_hours: number;
  /** اعتذاراتٌ بعد التأكيد تحجبه (١–١٠). */
  guarantee_ban_threshold: number;
  /** نافذةُ العدِّ ومدّةُ الحجب معاً بالأيام (١–٣٦٥). */
  guarantee_ban_days: number;
  /** **رسمُ الطرد للكبتن** (§٦٣-ج/٤) — فوق سعر الاقتصادي، نصٌّ بثلاث خاناتٍ كأيِّ مال، **وصفرٌ يُخفي الخدمة** ولو اشتعل مفتاحُها.
   *  ويُجمَّد على الرحلة لحظةَ طلبها، فتعديلُه يحكم ما يأتي. */
  parcel_fee: string;
  /** **رسمُ «أحضر غرضي» للكبتن** (§٧٢-ج/١) — كرسم الطرد افتراضاً، ويُضبط وحدَه؛ **وصفرٌ يُخفي الخدمة** ولو اشتعل مفتاحُها. */
  parcel_fetch_fee: string;
  /** **بالساعة** (§٦٣-ج/٥) — سعرُ الساعة نصٌّ بثلاث خاناتٍ **شاملاً كيلومتراتِ الساعة**، **وصفرُه يُخفي الخدمة** ولو اشتعل مفتاحُها؛
   *  وكيلومتراتُ الساعة (٠–٢٠٠)، ودقائقُ إلغاء الراكب بعد وصول الكبتن من سعر الساعة (٠–٢٤٠)، وأقصى الساعات في الطلب (١–٢٤).
   *  **وتُجمَّد الثلاثةُ الأولى على الرحلة لحظةَ طلبها** — فتعديلُها يحكم ما يأتي. */
  hourly_rate: string;
  hourly_km_per_hour: number;
  hourly_max_hours: number;
  /** **المشوارُ الثابت** (§٦٣-ج/٦) — **الخصمُ نسبةٌ** نصّاً (٠ إلى ما دون ١٠٠) يتقاسمه الكبتنُ وTAXO بقدر نسبة العمولة، **وصفرُه يُخفي
   *  الخدمة** ولو اشتعل مفتاحُها؛ **وحافزُ الكبتن المعتمد لكلِّ رحلةٍ** مالاً بثلاث خاناتٍ من TAXO (صفرٌ لا حافز)؛ **وأقصى أيام التعليق**
   *  لكلِّ اشتراك (٠–٣١). **والخصمُ يُجمَّد على الاشتراك لحظةَ شرائه** — فتعديلُه يحكم ما يُشترى بعده. */
  commute_discount_percent: string;
  commute_captain_incentive: string;
  commute_max_suspend_days: number;
  /** **بين المدن** (§٦٣-ج/٧) — **مهلةُ الإلغاء بالساعات قبل الانطلاق** (١–٤٨): قبلها يلغي الكبتنُ رحلتَه بلا أثر، **وعندها تُلغى وحدَها
   *  رحلةٌ لم يبلغ محجوزُها أقلَّ ما ينطلق به** ويُردّ للركّاب كاملاً. وتُقرأ حيّةً لا مجمَّدة: تعديلُها يحكم الرحلاتِ القائمةَ كذلك. */
  intercity_cancel_deadline_hours: number;
  /** **الاسترداد الأسبوعي** (§٦٣-ج/٨) — **المبلغُ الثابت** نصٌّ بثلاث خاناتٍ من TAXO ينزل في محفظة الراكب في اليوم الأخير من أسبوعه،
   *  **وصفرُه يُخفي الخدمة** ولو اشتعل مفتاحُها؛ **وأيامُ الأسبوع بلا جمعته** (٢–١٤، ٦ افتراضاً). **ويُجمَّدان على السلسلة لحظةَ بدئها**
   *  — فتعديلُهما يحكم ما يبدأ بعده. */
  cashback_amount: string;
  cashback_days: number;
  /** **محادثةُ الرحلة ومكالمتُها** (§٦٦) — كم تبقى المحادثةُ وسجلُّ المكالمات بعد انتهاء الرحلة (٩٠ افتراضاً)، **والتسجيلُ (مطفأٌ
   *  افتراضاً، ولا يُشعَل قبل نشر سطره)** ومدّةُ حفظ ملفّاته. */
  chat_retention_days: number;
  call_recording_enabled: boolean;
  call_recording_retention_days: number;
}

/** مآلُ دَينٍ لم يعد صاحبُه — **الإدارةُ تختار والكودُ لا يحسم** (قرارُ المالك).
 *  و`admin_decides` ليست فعلاً للدورة: تتركه معلّقاً ظاهراً ليشطبه إنسانٌ
 *  باسمه، وإلا صارت هي و`company_bears` خياراً واحداً. */
export type UnpaidCancellationOutcome =
  | "keep_pending"
  | "admin_decides"
  | "company_bears";

export type CancellationChargeStatus =
  | "pending"
  | "settled"
  | "waived"
  | "written_off";

/** رسمُ إلغاءٍ واحد بطرفَيه — **والاسمُ لا المُعرّف**: قرارُ الإعفاء قرارٌ في
 *  حقِّ إنسانَين، ومن يقرأ ثمانيةَ محارفَ من UUID لا يعرف عمّن يقرّر. */
export interface CancellationChargeRow {
  id: string;
  ride_id: string;
  country_code: CountryCode;
  amount: string;
  currency: string;
  status: CancellationChargeStatus;
  payer_name: string | null;
  payer_phone: string | null;
  beneficiary_driver_id: string;
  beneficiary_name: string | null;
  /** الحاملُ (§6-أ) — وحضورُه يعني أن الراكب سدَّد نقداً وأن المطلوبَ الآن
   *  تحويلٌ من يدِ كبتن، لا مطالبةُ راكب. */
  carrier_driver_id: string | null;
  carrier_name: string | null;
  carrier_due_at: string | null;
  collected_from_ride_id: string | null;
  settled_at: string | null;
  waive_reason: string | null;
  writeoff_reason: string | null;
  created_at: string;
  /** **أوسامُ التجربة لكلِّ اسم** (SPEC §٦٥-ج) — رسمٌ يمسّه حسابُ تجربةٍ يبقى معلّقاً هنا لإعفاء المشرف، فيُعفى وهو معروف */
  payer_is_test: boolean;
  beneficiary_is_test: boolean;
  carrier_is_test: boolean;
}

/** حالُ سدادِ رحلة — **محسوبةٌ في الخلفية، ومرآتُها هنا**
 * (`backend/app/services/settlement.py`).
 *
 * كانت كلُّ شاشةٍ تستنتجها بمقارنةٍ خاصةٍ بها فأخطأت ثلاثٌ من أربع: `pending`
 * تُقرأ «اكتمل الدفع»، ورحلةٌ ملغاةٌ تُقرأ «مسدَّدة»، ونزاعٌ مفتوحٌ لا يُرى.
 * وهي قاعدةُ القسم 14 نفسُها — القرارُ الماليُّ في الخلفية والواجهةُ تعرض.
 */
export type SettlementState =
  | "not_due"
  | "due"
  | "awaiting"
  | "disputed"
  | "settled";

/** حالُ جلسة بوابة واتساب الذاتية — **خمسٌ لا اثنتان**.
 *
 * `linked` مرتبطة · `awaiting_qr` تنتظر إنساناً يمسح رمزاً · `disconnected`
 * سقطت وتعود وحدها · `unreachable` البوابةُ نفسُها لا تُجيب · `off` العقدُ
 * ليس على القناة الذاتية.
 *
 * **ودمجُها في «متصل/غير متصل» هو ما يجعل جلسةً تسقط صامتة**: من يقرأ «غير
 * متصل» لا يعرف أينتظر فعلاً منه أم شبكةً تعود — وتسجيلُ المستخدمين واقفٌ
 * طوال ترددِه.
 */
export interface WhatsAppSession {
  state: "linked" | "awaiting_qr" | "disconnected" | "unreachable" | "off";
  phone: string | null;
  since: string | null;
  last_error: string | null;
  /** `true` يعني «لن تعود وحدها» — امسح رمزاً أو بدّل القناة. */
  needs_human: boolean;
  queue_depth: number;
  /** نصٌّ خامٌّ ترسمه اللوحةُ مربّعاً في المتصفح — لا صورةٌ من خدمةٍ خارجية. */
  qr: string | null;
  /** `false` يعني أن البوابة تعمل بشروطها المتشدّدة فترفض **كلَّ** قالبٍ محرَّر. */
  template_rules_loaded: boolean;
  template_rules_error: string | null;
  /** آخرُ رسالةٍ سقطت إلى النصِّ المدمج — **الأثرُ المرئيُّ للاحتياط**. */
  last_template_fallback: {
    purpose?: string;
    violations?: string[];
    at?: string;
  } | null;
  /** المحرّكُ العامل والبدائل — زرٌّ لكلِّ بديل (أمرُ المالك ٢٠٢٦-١٢-٠٧). */
  engine: string | null;
  engines: { id: string; label: string }[];
}

/** مكتبةٌ في بوّابة واتساب (البند ٢-ب) — تعمل مع أخواتها، ولكلٍّ ربطُها. */
export interface WhatsAppEngineRow {
  id: string;
  label: string;
  enabled: boolean;
  position: number;
  state: string;
  phone: string | null;
  since: string | null;
  last_error: string | null;
  needs_human: boolean;
  /** **متوقّف** (البند ٠، ٢٠٢٦-١٢-١٠): ينتظر رمزاً ولا رمزَ منذ ثلاث دقائق، أو يسقط قبل عرضه مراراً — بوّابةٌ أقدمُ لا ترسله */
  stalled?: boolean;
  qr_available: boolean;
  queue_depth: number;
}

/** سطرٌ في ترتيب قنوات الرمز لدولة: `wa:<المكتبة>` أو `sms` أو `email`. */
export interface OtpChannelRow {
  id: string;
  enabled: boolean;
  label?: string;
  daily_limit?: number | null;
  per_minute_limit?: number | null;
  gateway_phone?: string | null;
}

export interface OtpChannelCount {
  sent: number;
  failed: number;
}

/** صفحةُ «قنوات رمز التحقّق» لدولة (SPEC §١٣٧). `saved=false` = السلوكُ السابقُ معروضاً ولم يُحفظ ترتيب. */
export interface OtpChannels {
  country_code: string;
  saved: boolean;
  channels: OtpChannelRow[];
  engines: WhatsAppEngineRow[];
  sms: { online: boolean | null; last_seen?: string | null; battery?: number | null; error?: string | null } | null;
  stats: Partial<Record<"today" | "week" | "month", Record<string, OtpChannelCount>>>;
}

/** سقوفُ طلب رمز التحقق لدولة (قرارُ المالك 2026-08-16).
 *
 * **ثلاثةُ سقوفٍ لا واحد**: نافذةٌ قصيرة (رشقٌ آليّ)، ويوميّ (من ينتظر الساعة
 * ثم يعود)، **وعمرُ التسجيل** — وهو الذي لا يُشترى بالصبر، لأن التسجيل حدثٌ
 * مرةً لا حدثٌ متكرر. **وصفرُ أيِّها يعني «لا سقف»** ويُكتب صراحةً: هذه حرّاسٌ
 * لا ميزات، فانفتاحُها قرارٌ مكتوبٌ لا سكوت.
 */
export interface OtpSetting {
  country_code: CountryCode;
  window_minutes: number;
  max_per_window: number;
  max_per_day: number;
  max_per_registration: number;
  lockout_minutes: number;
  resend_base_seconds: number;
  resend_max_seconds: number;
  /** **سلّمُ القفل بالدقائق** (أمرُ المالك ١٣/١٢) — كلُّ سقفٍ يُبلَغ يقفل الرقمَ الدرجةَ التالية؛ افتراضُه ١ ⇐ ٥ ⇐ ١٥ ⇐ ٣٠ ⇐ ٦٠ */
  lock_ladder_minutes: number[];
}

/** سطرٌ في **«الأرقام المقفلة»** (أمرُ المالك ١٣/١٢) — **الرقمُ مقنَّعٌ دائماً**، والفكُّ بمعرّف السطر لا بالرقم */
export interface OtpLock {
  id: string;
  phone_masked: string;
  country_code: CountryCode | null;
  level: number;
  minutes: number;
  reason: string;
  reason_label: string;
  locked_at: string;
  until: string;
  active: boolean;
  remaining_seconds: number;
  unlocked_by: string | null;
  unlocked_at: string | null;
}

export interface OtpLocks {
  active: OtpLock[];
  recent: OtpLock[];
  /** من يملك «فكّ القفل» — الزرُّ له وحدَه، والخلفيّةُ تفرضه */
  can_unlock: boolean;
}

/** أرقامٌ بلغت سقفاً اليوم — **رؤيةٌ لا منع**: تكرارٌ مشبوهٌ يُرى قبل أن يحرق
 *  رقمَ الإرسال، لا بعده. */
export interface OtpExhausted {
  day: string;
  phones: string[];
}

// --------------------------------------------- المهامُّ والمستويات (البند ٥٣)

export interface Mission {
  id: string;
  country_code: CountryCode;
  month: string;
  title: string;
  description: string | null;
  metric: string;
  target: string;
  is_active: boolean;
}

export interface LevelSetting {
  country_code: CountryCode;
  level: number;
  discount_meters: number;
}

/** **كم كبتناً في كل مستوى ومتى حُسب** — مجموعٌ في الخلفية (القسم 14). */
export interface LevelOverview {
  country_code: CountryCode;
  enabled: boolean;
  counts: Record<string, number>;
  settings: LevelSetting[];
  last_computed_at: string | null;
}

export interface Badge {
  id: string;
  key: string;
  label: string;
  description: string | null;
  icon: string | null;
  is_active: boolean;
}

// ------------------------------------------- النسخُ الاحتياطي (خطةُ النسخ)

export interface BackupSettings {
  enabled: boolean;
  frequency: string;
  weekday: number | null;
  hour_local: number;
  keep_count: number;
  alert_after_hours: number;
  alert_unpulled_count: number;
  max_bytes: number | null;
}

/** صفٌّ في الجدول — **ومصدرُه القرصُ لا جدولُ القاعدة**. */
export interface BackupRow {
  name: string;
  taken_at: string | null;
  alembic_revision: string | null;
  encrypted: boolean;
  size_bytes: number;
  /** يكتبها سكربتُ السحب على القرص — والسحبُ لا يمرّ بالتطبيق أصلاً. */
  pulled: boolean;
}

export interface BackupState {
  settings: BackupSettings;
  backups: BackupRow[];
  last_success_at: string | null;
  stale_hours: number | null;
  unpulled: number | null;
  disk_percent: number | null;
  total_bytes: number;
}

/** قوالبُ رسالة رمز التحقق (2026-08-19) — عالميةٌ لأن الرقمَ عالمي. */
export type OtpTemplateViolation = { code: string; message: string };

export type OtpTemplate = {
  purpose: "registration" | "password_reset";
  label: string;
  body: string;
  is_default: boolean;
  preview: string;
  /** الرمزُ في المعاينة عيّنةٌ وحدَه — لا رمزَ حقيقياً قبل الإرسال. */
  preview_sample_code: string;
  violations: OtpTemplateViolation[];
  rejected_at_send: boolean;
  updated_at: string | null;
};

export type OtpTemplates = {
  templates: OtpTemplate[];
  max_body_bytes: number;
  required_variables: string[];
  optional_variables: string[];
  applies_to_transport: string;
};

/** حسابُ المشرف نفسِه — اسمُ مستخدمٍ لا رقمَ هاتف (SPEC §25.9).
 *
 * `has_phone=false` يعني **لا استعادةَ ذاتية**: كلمةُ المرور تُعاد من الخادم
 * وحدَه، ومن يفقد الوصولَ إلى الخادم يفقد اللوحة. خطرٌ مقبولٌ مكتوب.
 */
export interface AdminAccount {
  username: string | null;
  /** حسابُ طوارئ — لا يُستعمل يومياً، ودخولُه يُكتب في التدقيق. */
  is_break_glass: boolean;
  has_phone: boolean;
  /** **كلمتُه وضعها غيرُه** (SPEC §٧٦-م/٢) — وكلُّ بابٍ آخرَ يردّه `password_change_required` حتى يغيّرها. */
  must_change_password: boolean;
}


/** **ملاحظةٌ من «أرسل ملاحظة»** (SPEC §٧٦/٤) — مَن أرسل · أيُّ تطبيق · أيُّ إصدار · متى. */
/** **مفتاحُ وضع الضيف لكلِّ تطبيق** (SPEC §٧٦-ن/٤). */
export interface GuestMode {
  rider: boolean;
  driver: boolean;
}

export type AdminFeedback = {
  id: string;
  /** `null` لملاحظة ضيف (SPEC §٧٦-ن/٣) — بلا حسابٍ ولا اسمٍ ولا رقم */
  user_id: string | null;
  is_guest: boolean;
  user_name: string | null;
  user_phone: string | null;
  /** `rider` أو `driver` — **التطبيقُ الذي كُتبت منه** */
  app: string;
  message: string;
  /** إصدارُ الغلاف المثبَّت `الإصدار+البناء` */
  app_version: string | null;
  /** حزمةُ الشاشات المحمَّلة */
  web_build: string | null;
  platform: string | null;
  route: string | null;
  has_screenshot: boolean;
  created_at: string;
  handled_at: string | null;
  /** **«شاركنا ملاحظاتك»** (SPEC §١٦٢/٦): النوعُ وطرازُ الجهاز والحالُ كما يراها المرسل وردُّ الدعم */
  kind: "suggestion" | "problem" | "thanks" | null;
  device_model: string | null;
  state: "new" | "in_progress" | "replied";
  reply: string | null;
  in_progress_at: string | null;
  replied_at: string | null;
};

/** **«التقييم داخل التطبيق»** (SPEC §١٦٢/٨) — التكرارُ و«بعد التسجيل»؛ والتشغيلُ مفتاحا ميزةٍ لكلِّ دولة */
export type AppRatingSettings = {
  interval_days: number;
  after_signup: boolean;
  updated_at: string | null;
};

/** **«قيّم الآن» نقراتٌ لا تقييمات** — Google لا يخبر من قيّم؛ التقييماتُ نفسُها في Play Console */
export type AppRatingStats = {
  shown: number;
  rate_now: number;
  later: number;
  never: number;
  feedback: number;
};

export type AdminFeedbackPage = {
  items: AdminFeedback[];
  total: number;
  new_count: number;
};

/** **المتّصلون الآن وعتبتا الإنذار** (SPEC §٧٦/٢) — والتنبيهُ حيٌّ من العدد، لا من آخر إشعار. */
export type Capacity = {
  captains: number;
  riders: number;
  alert_captains: number;
  alert_riders: number;
  /** **مجموعُهما معاً** (الترحيلة `0229`) — ما قاسه اختبارُ الحمل */
  alert_total: number;
  captains_alerting: boolean;
  riders_alerting: boolean;
  total_alerting: boolean;
  alerting: boolean;
  last_alert_at: string | null;
};

/** بلاغُ صورةِ راكبٍ — **الصورةُ محجوبةٌ الآن**، والقرارُ يُعيد أو يحذف. */
export type PhotoReport = {
  id: string;
  subject_id: string;
  subject_name: string | null;
  subject_phone: string | null;
  reported_by: string;
  reporter_name: string | null;
  ride_id: string;
  created_at: string;
  resolution: string | null;
};


/** حدُّ خريطةِ الراكب لسوقٍ واحد — **لا حدُّ التوزيع** (`models/map_setting.py`). */
export type MapSetting = {
  country_code: CountryCode;
  nearby_radius_km: string;
  nearby_max_count: number;
  /** **اقتراحُ نقطة الالتقاط** (§٩٧/١١) */
  pickup_suggest_enabled: boolean;
  updated_at: string | null;
};


// ───────────────────────────────── مركباتُ الكراج والمتجر (2026-08-22)

/** درجاتُ الندرة — **نصٌّ في الخلفية لا تعدادُ Postgres**، فدرجةٌ خامسةٌ
 *  غداً كودٌ بلا ترحيلة (`models/vehicle_skin.py`). */
export type SkinRarity = "common" | "premium" | "rare" | "legendary";

/** سعرُ مركبةٍ في سوق — **والعملةُ تُشتقّ من الدولة ولا تُرسَل**. */
export type SkinPrice = {
  country_code: CountryCode;
  /** نصٌّ لا رقم: `NUMERIC(12,3)` يُسلسَل نصّاً، و§14 تمنع `Number`. */
  price: string;
};

/** صفُّ الكتالوج كما تراه اللوحة — **بحاله لا مصفّىً بسوق**. */
export type AdminSkin = {
  id: string;
  name: string;
  rarity: SkinRarity;
  /** مسارٌ نسبيٌّ يبنيه العميلُ على أصله — و`""` تعني «لا رسمةَ بعد». */
  store_image_url: string;
  map_image_url: string;
  map_scale_percent: number;
  map_rotates: boolean;
  visible_before_accept: boolean;
  max_supply: number | null;
  level_required: number | null;
  valid_from: string | null;
  valid_until: string | null;
  is_gift: boolean;
  is_public_default: boolean;
  is_feminine: boolean;
  feminine_drivers_only: boolean;
  is_active: boolean;
  /** **مجموعةُ ٢٠٢٦** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني) — الفئةُ والتأثيرُ والميزةُ الشكليّة، و`null` للكتالوج السابق */
  collection_tier?: "rare" | "excellent" | "golden" | "founder" | null;
  map_effect?: MapEffectKey | null;
  perk?: string | null;
  badge?: string | null;
  /** سيارةُ المؤسِّس — هديّةٌ لا تُباع ولا تظهر في المتجر */
  founder_edition?: boolean;
  /** **مركبةٌ أم تأثير** (قسمُ «التأثيرات»، ٠٢٣٥) — والتأثيرُ يُسعَّر هنا كالمركبة، وبلا سعرٍ «غيرُ معروضٍ للبيع» */
  kind?: "car" | "effect";
  /** **للهدايا وحدَها** (٠٢٤٠) — لا يُعرض في المتجر ولا يُشترى، ويُعطى من «أرسل هديّة» */
  gift_only?: boolean;
  /** **مجموعةٌ قديمةٌ أُخفيت من المتجر** (٠٢٣٩) — يبقى صفُّها وملّاكُها */
  retired_from_store?: boolean;
  prices: SkinPrice[];
  owners_count: number;
  sold_count: number;
  /** **مجموعٌ في الخلفية** (§14) — عملةٌ ← مبلغٌ نصّاً بثلاث خانات. */
  revenue: Record<string, string>;
};

/** صفٌّ في سجلِّ مشتريات المركبات — **مالٌ خرج من محفظة كبتن**. */
export type SkinPurchaseRow = {
  id: string;
  driver_id: string;
  driver_name: string;
  driver_phone: string;
  /** **كبتنُ تجربة** (SPEC §٦٥-ج) — صفُّه باقٍ في السجلّ وخارجَ المجاميع، فيُوسَم حيث يبقى */
  driver_is_test: boolean;
  skin_id: string;
  skin_name: string;
  rarity: SkinRarity;
  /** `purchase` · `gift` · `grant` — **يُقرأ ولا يُستنتج من غياب المبلغ**. */
  source: string;
  /** `null` للهديّة والمنحة — **ولا يُرسم صفراً**: صفرٌ يعني «دُفع لا شيء». */
  price_paid: string | null;
  currency: string | null;
  is_active_for_driver: boolean;
  created_at: string;
};

/** **المجاميعُ على الجدول كلِّه لا على الصفحة** (§14) — تصل مجموعةً. */
export type SkinPurchases = {
  rows: SkinPurchaseRow[];
  total: number;
  revenue_by_currency: Record<string, string>;
  gifted_count: number;
  granted_count: number;
  free_month_grants: number;
};

export type SkinStats = {
  top_selling: AdminSkin[];
  revenue_by_currency: Record<string, string>;
  total_owned: number;
};

/** رسمةٌ **مشحونةٌ مع الخلفية** — تُربط بمفتاحها بلا رفعِ ملفّ. */
export type BundledSkinAsset = {
  key: string;
  name: string;
  rarity: string;
  shell?: string;
  body?: string;
  note?: string;
  feminine?: string;
};

/** ناتجُ **التجربة الجافّة**: الرسمةُ بعد القصِّ والتصغير، بلا كتابةِ شيء.
 *
 * وهي ما تعرضه المعاينةُ — **لا الملفَّ الخام**: الهوامشُ الشفافةُ تُقصّ عند
 * الحفظ، فمعاينةُ الخام تُري المشرفَ حجماً غيرَ الذي سيُرسم، فيضبط النسبةَ
 * على ما لن يقع.
 */
export type SkinArtworkPreview = {
  store_image: string;
  map_image: string;
  media_type: string;
  source_size: number[] | null;
  trimmed: number[] | null;
  store_bytes: number;
  map_bytes: number;
};

/** مطالبةُ دفعٍ يدويّة — **ومصدرُها معها** فيُقرأ في التدقيق ولا يُخمَّن. */
export interface CliqClaim {
  /** **من دفع — بالاسم والرقم** (قرارُ المالك 2026-09-01).
   *
   *  وكانت القائمةُ تعرض مبلغاً ومرجعاً ووقتاً **ولا شيءَ يقول من**. */
  payer_name: string | null;
  payer_phone: string | null;
  /** **لحظةُ قوله «حوّلتُ»** — و`null` تعني «فتح الشاشةَ ولم يقل بعد». */
  declared_paid_at: string | null;
  id: string;
  cart_id: string;
  user_id: string;
  amount: string;
  currency: Currency;
  status: "created" | "paid" | "failed" | "cancelled";
  source: "manual" | "acquirer";
  /** **مرآةُ `ProviderOrderPurpose` حرفاً** — كانت `"ride"` ولا `debt`، فتُرسم «debt» خاماً ولا يمسكها المُصرِّف. */
  purpose: "ride_payment" | "wallet_topup" | "subscription" | "debt";
  failure_reason: string | null;
  created_at: string;
}

// ═══════════ مستحقّاتُ الكباتن (الترحيلة `0061`) ═══════════
//
// **بيتُ دَينٍ ثالثٌ لا رصيدٌ سالب**: عمولةُ رحلةٍ قبض الكبتنُ أجرتها بيده.

export interface DriverDebtRow {
  id: string;
  driver_id: string;
  driver_name: string;
  driver_phone: string | null;
  /** **كبتنُ تجربة** (SPEC §٦٥-ج) — دَينُ رحلةِ كاشٍ تجريبيّةٍ يُشطب وهو معروف */
  driver_is_test: boolean;
  amount: string;
  collected: string;
  currency: string;
  status: "outstanding" | "settled" | "written_off";
  // **و«بين المدن» مصدرٌ ثانٍ** (§٦٣-ج/٧): عمولةُ السيارة الكاملة قبضها الكبتنُ نقداً
  source: "ride_commission" | "intercity_commission";
  ride_id: string | null;
  created_at: string;
}

/** مطالبةُ سدادٍ يدويّةٍ بكليك — نفسُ شكل مطالبة الاشتراك، وهو مقصود. */
export interface DebtClaimRow {
  id: string;
  cart_id: string;
  amount: string;
  currency: string;
  status: "created" | "paid" | "failed" | "cancelled";
  failure_reason: string | null;
  created_at: string;
  /** **كبتنُ تجربة** (SPEC §٦٥-ج) — مطالبةٌ فُتحت قبل الوسم لا يقبلها التأكيد، فتُوسَم كي يُعرف لمَ */
  driver_is_test: boolean;
}

/** نمطُ عرض الطلب (SPEC §5.3، قرارُ المالك 2026-08-30). */
export type DispatchMode = "sequential" | "broadcast";

/** قواعدُ التوزيع لسوق — **صارت إعداداً بعد أن كانت ثابتاً في الشيفرة**. */
/** **«تفاوض» لسوق** (SPEC §٩٢-ب) — **والغائبُ مطفأ** ولا صفَّ له. والحدودُ صورةٌ عن قيود القاعدة. */
export interface NegotiationSetting {
  country_code: CountryCode;
  enabled: boolean;
  /** **الحدُّ الأدنى نسبةً من التقدير** (10–100) */
  min_percent: number;
  /** **ومبلغٌ ثابتٌ لا ينزل العرضُ تحته** — والأعلى من الاثنين يحكم؛ و`null` بلا مبلغ */
  min_amount: string | null;
  driver_timeout_seconds: number;
  rider_timeout_seconds: number;
  /** **سقفُ العرض المقابل** نسبةً فوق عرض الراكب، و`null` بلا سقف */
  max_counter_percent: number | null;
  /** **كم كبتناً يُعرض عليه الطلب** قبل «لا كبتن»، و`null` = محاولاتُ التوزيع */
  max_drivers: number | null;
  /** **الفئاتُ بمفاتيحها**، والفارغةُ = كلُّ الفئات */
  categories: string[];
}

export interface DispatchSetting {
  country_code: CountryCode;
  mode: DispatchMode;
  offer_timeout_seconds: number;
  /** بطاقةُ غير المتّصل — تبدأ حين يفتح الإشعار (أمرُ المالك ٣١/١٢ الثاني) */
  offline_offer_timeout_seconds: number;
  /** **الكابتنُ البعيد و«الراكب غير موجود»** (أمرُ المالك ٣١/١٢) */
  far_ask_km: number;
  far_ask_minutes: number;
  far_answer_seconds: number;
  no_show_wait_minutes: number;
  max_attempts: number;
  total_timeout_seconds: number;
  /** **تبريدٌ لا استبعادٌ دائم** — والصفرُ ممنوعٌ في القاعدة. */
  cooldown_seconds: number;
  broadcast_batch_size: number;
  /** **«وجهتي»** (البند ١٥) — مرّاتُ اليوم، و`0` يطفئها في السوق. */
  destination_daily_uses: number;
  /** والانحرافُ المقبولُ عن الطريق المباشر إلى الوجهة، بالمئة. */
  destination_detour_percent: number;
  /** **«الأعلى يأخذ الأدنى»** (SPEC §١٢٠): `off` كما كان · `choice` النمط أ «باختيار الكابتن» · `mandatory` النمط ب «إلزامي للجميع» */
  serves_lower_mode: ServesLowerMode;
  /** افتراضُ مفتاح الكابتن في النمط أ */
  serves_lower_choice_default: boolean;
  /** `same_first` كابتنُ الفئة المطلوبة أوّلاً عند التقارب · `nearest` الأقربُ أيّاً كانت فئتُه */
  serves_lower_order: ServesLowerOrder;
  /** ما يُعدّ «تقارباً» بالأمتار */
  serves_lower_margin_meters: number;
}

export type ServesLowerMode = "off" | "choice" | "mandatory";
export type ServesLowerOrder = "same_first" | "nearest";

/** **درجةٌ في جدول الطور الآليّ** (§٧٥-ج) — «حتى هذا العدد ⇒ هذا الفاصل»، والأخيرةُ بلا حدّ. */
export interface BroadcastStep {
  max_online: number | null;
  seconds: number;
}

export interface BroadcastChange {
  created_at: string;
  source: "automatic" | "admin";
  online_count: number;
  old_seconds: number | null;
  new_seconds: number;
}

/** **بثُّ موقع الكبتن** (§٧٥-ج) — ما كُتب، و`live` ما يعمل الآن (من Redis)، و`changes` سجلُّه. */
export interface BroadcastSettings {
  mode: "manual" | "automatic";
  available_seconds: number;
  heading_seconds: number;
  trip_send_seconds: number;
  trip_record_seconds: number;
  move_meters: number;
  heartbeat_seconds: number;
  auto_steps: BroadcastStep[];
  /** **عتبتا إنذار السعة** (§٧٦/٢) — متّصلون في اللحظة نفسِها */
  alert_captains: number;
  alert_riders: number;
  alert_total: number;
  updated_at: string | null;
  live: {
    mode: string;
    available_seconds: number;
    presence_ttl: number;
    online: number | null;
    checked_at: string | null;
    changed_at: string | null;
  };
  changes: BroadcastChange[];
}

// ═══════ بلاطاتُ الخدمات واللافتات (الترحيلة `0063`) ═══════

export type ServiceTileStatus = "soon" | "active" | "hidden";
export type BannerLinkKind = "internal" | "external" | "none" | "in_app_review";

export interface ServiceTileRow {
  id: string;
  country_code: CountryCode;
  key: string;
  title: string;
  subtitle: string | null;
  icon: string;
  audience: CampaignAudience;
  sort_order: number;
  /** **فعّالةٌ بلا مقصدٍ مبنيٍّ لا تُقبل** — يمنعها البابُ بعلّته. */
  destination: string | null;
  status: ServiceTileStatus;
  /** **مدّةُ شارة «جديد»** — تختفي بانقضائها بلا نشر. */
  new_until: string | null;
  /** **أوّلُ ظهورٍ لأحد** — و`null` مسوّدةٌ لم يرَها إنسان، **وهي وحدَها ما
   *  يُحذف**. وما عُرض مرّةً يُخفى: حذفُه يمحو شاهداً على ما رآه الناس. */
  first_shown_at: string | null;
}

export interface PromoBannerRow {
  id: string;
  country_code: CountryCode;
  title: string;
  body: string | null;
  /** **الرقمُ الكبير** («30%»، §٦٢-ج/٢٦) — ثمانيةُ أحرفٍ على الأكثر، و`null` لافتةٌ بلا رقم. */
  headline: string | null;
  icon: string | null;
  audience: CampaignAudience;
  sort_order: number;
  starts_at: string;
  /** **إلزاميّة**: لافتةٌ بلا مدّةِ انتهاءٍ لا تُقبل. */
  ends_at: string;
  link_kind: BannerLinkKind;
  link: string | null;
  /** نصُّ لسان الزرّ (≤١٤) — و`null` «التفاصيل» (أو «قيّم الآن» لإعلان التقييم) */
  cta_label?: string | null;
  /** **العرضُ الذي تتبعه** (مفتاحُ لوحة العروض، 0225): لا تظهر إلا والعرضُ «فعّال» — و`null` بلا ربط. */
  offer_key?: string | null;
  /** سببُ حجبها عن الناس — و`null` إن كانت تبلغهم. */
  blocked_reason?: string | null;
  is_active: boolean;
  /** **أوّلُ إشعالٍ داخل نافذتها** — و`null` مسوّدةٌ تُحذف. */
  first_shown_at: string | null;
}


/** حملةُ تأكيد الأرقام (قرارُ المالك 2026-08-31). */
export type VerificationCampaignStatus =
  | "draft"
  | "running"
  | "paused"
  | "done"
  | "cancelled";

export interface VerificationCampaignRow {
  id: string;
  country_code: CountryCode;
  status: VerificationCampaignStatus;
  deadline_days: number;
  started_at: string | null;
  /** **لحظةُ التجمّد الآليّ** — و`null` تعني «تعمل». */
  paused_at: string | null;
  finished_at: string | null;
  /** **كم حساباً تشمله الآن** — يُقرأ **قبل** الضغط لا بعده. */
  scope_size: number;
  enrolled: number;
  suspended: number;
  resolved: number;
}

/** ما يملكه مشرفٌ — **ومن أين جاء** (البند ٥، §39٫٥).
 *
 * **و`explicit` ليس تفصيلاً**: مشرفٌ بلا صفوفٍ **ليس بلا صلاحيات** — يُقرأ
 * بافتراض دوره، **وبغير هذا الحقل يظنّ القارئُ أن الجدولَ الفارغَ منعٌ**.
 */
export interface AdminPermissions {
  user_id: string;
  name: string;
  roles: UserRole[];
  permissions: string[];
  explicit: boolean;
  /** **موقوفٌ بيد المالك** — لا يدخل اللوحة، وصلاحيّاتُه محفوظةٌ لإعادته. */
  blocked: boolean;
  /** **نظيرُ المالك** (أمرُ المالك ٢٠٢٦-١٢-١٢) — المالكُ أو كاملُ الصلاحيّات: يُرسم له كلُّ ما يُرسم للمالك. */
  owner_like?: boolean;
}

// ------------------------------------------------------- سجلُّ الإصدارات

/** التطبيقاتُ الثلاثة — **مرآةُ `ClientApp`**، ويحرسها `check:enums`. */
export type ClientApp = "rider" | "driver" | "panel";

/** نظامُ الحزمة — **مرآةُ `ReleasePlatform`**، ويحرسها `check:enums`. ولا `web`:
 *  لا حزمةَ في متصفّحٍ لتُحدَّث. **ورقمُ iOS يُرقَّم وحدَه** (قرارُ المالك 2026-10-12). */
export type ReleasePlatform = "android" | "ios";

/** **المتجرُ الذي ثبّت الحزمة** — مرآةُ `ReleaseSource`، ويحرسها `check:enums`. و`default` = Google Play والموقع (أمرُ المالك ٢٠/١١ السابع). */
export type ReleaseSource = "default" | "galaxy" | "huawei" | "xiaomi" | "oppo" | "vivo" | "honor" | "palm" | "uptodown" | "aptoide";

/** إصدارٌ مسجَّل — **والرقمُ `versionCode` لا اسمُ نسخة**.
 *
 * `versionName` ثابتٌ في هذه الشجرة (قِيست حزمتان بـ`1.0` و`1.1` ورقمُهما
 * `392`)، **و`versionCode` هو ما يفرّق بناءً عن بناءٍ عند أندرويد نفسِه**.
 */
export interface AppRelease {
  id: string;
  app: ClientApp;
  /** **ولكلِّ (تطبيق، نظام) صفٌّ حاكمٌ ورابط** — رابطُه ما يفتحه زرُّ «تحديث» هناك. */
  platform: ReleasePlatform;
  /** **ولكلِّ متجرٍ صفٌّ حاكمٌ ورابط** — ومتجرٌ بلا صفٍّ يُحكم بصفِّ `default`. */
  source: ReleaseSource;
  build: number;
  min_supported_build: number;
  download_url: string;
  release_notes: string;
  reminder_hours: number;
  /** **أدنى غلافٍ تُرسم فيه الخريطةُ المفتوحة** — فارغٌ = لا غلاف (SPEC §١٠٥/٥). */
  open_map_min_build: number | null;
  /** **حدٌّ أدنى لكلِّ دولة** يحلّ محلَّ العامِّ فيها (SPEC §43، ٢٠٢٦-١١-٢٦) — `{"JO": 1573}`؛ فارغٌ = العامُّ في كلِّ الدول. */
  country_min_builds: Record<string, number>;
  /** أدنى حزمةٍ يستقبل بها الكابتن — ودونها يفتح حسابَه والدعم ولا يتّصل */
  min_online_build?: number | null;
  /** **أهذا هو الصفُّ الحاكم؟** — محسوبٌ في الخلفية لا بفرزِ صفحةٍ مقصوصة. */
  is_current: boolean;
  created_at: string;
  updated_at: string;
}

// ------------------------------------------------- بوّابةُ التحديث (البند ٨)

/** حكمُ الإقلاع — **محسوبٌ في الخلفية لا هنا** (§43).
 *
 * ثلاثةُ تطبيقاتٍ تقارن رقمين بأنفسها ثلاثُ نسخٍ من قاعدةٍ واحدة، تفترق
 * أوّلَ ما تتغيّر ولا شيءَ يفشل — وهي §14 مطبَّقةً على حكمٍ لا على مبلغ.
 *
 * **و`ok` بحقولٍ فارغةٍ تعني «لا سجلَّ لهذا التطبيق»**: غيابُ السجلِّ يعطّل
 * الحجبَ لا التطبيق.
 */
export interface AppVersion {
  state: "ok" | "optional" | "forced";
  /** `versionCode` آخرِ حزمةٍ مسجَّلة — لا اسمُ نسخة. */
  latest_build: number | null;
  min_supported_build: number | null;
  download_url: string | null;
  release_notes: string | null;
  /** كم يسكت التنبيهُ الاختياريُّ بعد إغلاقه — **من اللوحة لا من التطبيق**. */
  reminder_hours: number | null;
  /** **أيُرسم MapLibre في هذا الغلاف؟** — محسوبٌ في الخلفية من رقم الحزمة وحدِّ لوحة الإصدارات (SPEC §١٠٥/٥). */
  open_map: boolean;
}

// ------------------------------------------------ السياساتُ والشروط (البند ١٠)

/** أيُّ وثيقة — **وثيقتان مستقلّتان لا واحدة** (§34). */
export type PolicyDocType = "privacy_policy" | "terms_of_use";

/** أيُّ تطبيقٍ تخصّه — **ولا عضوَ للمشرف** بقرارٍ مكتوب (§34). */
export type PolicyApp = "rider" | "driver";

/** نسخةٌ من وثيقة — **وكلُّ حفظٍ نسخةٌ جديدة، ولا تحريرَ فوق نفسه**. */
export interface PolicyVersion {
  id: string;
  country_code: CountryCode;
  doc_type: PolicyDocType;
  app: PolicyApp;
  version: number;
  /** **أدنى نسخةٍ تُبرئ** — يكتبها بابُ الحفظ وحدَه. */
  min_accepted_version: number;
  body_ar: string;
  body_en: string | null;
  /** **النصُّ الفرنسيّ** (SPEC §٧٤-ل/١) — للجزائر؛ وفارغٌ لما سواها */
  body_fr?: string | null;
  requires_reconsent: boolean;
  is_published: boolean;
  published_at: string | null;
  /** **عددُ من وافق** — محسوبٌ في الخلفية، ومنه يُرسم زرُّ الحذف معطَّلاً. */
  consents: number;
  created_at: string;
}

/** صنفُ إصابةِ البحث العامّ — **وجهةٌ لا حال** (§39٫١٢٫٤).
 *
 * **ومعرّفُ الكبتن `drivers.id` ومعرّفُ الحساب `users.id`** — وأربعتُها UUID
 * لا تفترق بالنظر، **فالصنفُ هو ما يمنع فتحَ ملفِّ إنسانٍ آخر**.
 */
export type SearchKind = "user" | "driver" | "ride" | "claim";

/** إصابةٌ واحدة — **شكلُ `PickerOption` نفسُه بزيادة `kind`**، فالدرجُ يُرسم
 *  بمكوّن `Picker` القائم لا بمكوّنٍ ثانٍ بجانبه (§39٫١٢٫٨). */
export interface SearchHit {
  kind: SearchKind;
  id: string;
  label: string;
  hint: string | null;
}

export interface SearchHits {
  hits: SearchHit[];
}

/** بيانُ الجهة — **صفٌّ واحدٌ لا صفٌّ لكلِّ سوق**، وفراغُه حالٌ صحيحة. */
export interface OrgProfile {
  legal_name: string | null;
  address: string | null;
  privacy_email: string | null;
}

/** ما ينشره `GET /admin/site` — **الحقولُ نفسُها التي ينشرها البابُ العام**.
 *
 * **ولا حقلَ إداريٌّ زائد**: كلُّ ما في هذا الجدول عامٌّ بحكم بنائه، **فشاشةٌ
 * ترى أكثرَ ممّا يرى الزائرُ كانت ستوهم أن ثمّة سرّاً هنا** — وليس.
 */
export interface SiteSettings {
  hero_title: string;
  hero_subtitle: string;
  hero_note: string;
  announce_enabled: boolean;
  announce_text: string;
  announce_url: string;
  support_email: string;
  privacy_email: string;
  social_facebook: string;
  social_instagram: string;
  social_tiktok: string;
  social_x: string;
  social_whatsapp: string;
  hidden_sections: string[];
  hidden_cards: string[];
  /** **شارةُ «جديد»** على بطاقات الخدمات (SPEC §٧١-ج/٨) — الستُّ افتراضاً. */
  new_cards: string[];
  faq: { q?: string; a?: string; order?: number }[];
  /** **قسمُ الأسئلة في الموقع** — مطفأٌ افتراضاً (§٧١-ج/٩)، والبابُ العامُّ لا ينشر الأسئلةَ ما دام مطفأً. */
  faq_enabled: boolean;
  distribution_mode: string;
  play_url_rider: string;
  play_url_driver: string;
  ios_url: string;
  apk_page_enabled: boolean;
  policies_public: boolean;
  seo_description: string;
  /** **يُعرض ولا يُكتب من هذه الشاشة** — بيتُه `commission_settings`. */
  commission_percent: string;
  updated_at: string;
}

/** ما يُرسل — **وكلُّ حقلٍ اختياريّ**، و«لم يُرسَل» ليست «أُرسل فارغاً». */
export type SiteUpdate = Partial<Omit<SiteSettings, "commission_percent" | "updated_at">>;

/** حمولةُ تقرير العطب — **تعريفٌ واحدٌ يقرؤه البابُ والمُرسِل**.
 *
 * ونسختان تفترقان أوّلَ حقلٍ يُضاف، **فيُرسل العميلُ ما لا يقبله الباب**.
 * والخلفيةُ تُسقط ما ليس هنا أصلاً (`schemas/error_report.py`) — فهذا
 * التعريفُ **مرآةُ قائمةٍ بيضاءَ لا مصدرُها**.
 */
export type ErrorReportBody = {
  app: "rider" | "driver" | "panel";
  kind: "error" | "rejection" | "boundary" | "user_report";
  platform: "android" | "ios" | "web";
  release?: string;
  channel?: string;
  os_version?: string;
  device_hash: string;
  route?: string;
  name: string;
  message: string;
  stack?: string;
  component_stack?: string;
  /** خطواتُ ما قبل العطب — **الخادمُ يعيد بناءها من مفاتيحَ مسمّاة**. */
  breadcrumbs?: Crumb[];
  occurred_at: string;
  online: boolean;
  repeat: number;
  request_id?: string;
  note?: string;
};


// ------------------------------------------------ شاشةُ الأعطال (2026-09-20)

export type ErrorKind = "error" | "rejection" | "boundary" | "user_report";
export type ErrorStatus = "open" | "resolved" | "ignored";
export type ErrorPlatform = "android" | "ios" | "web";
/** **الافتراضُ «المتأثّرون»** — وهو الفرقُ الذي يجعل القائمةَ تُقرأ. */
export type ErrorSort = "users" | "last_seen" | "events" | "first_seen";

export type ErrorGroupRow = {
  /** أعلى إطارٍ في الأثر — `Payment.tsx:142` ونحوُه */
  culprit: string | null;
  /** **حُسمت يوماً ثمّ عادت** — ولا يُستنتج من الحال الراهنة */
  regressed_at: string | null;
  id: string;
  app: ClientApp;
  kind: ErrorKind;
  name: string;
  title: string;
  status: ErrorStatus;
  event_count: number;
  user_count: number;
  first_seen_at: string;
  last_seen_at: string;
  first_seen_release: string | null;
  last_seen_release: string | null;
  /** **سببُ الحسم أو الكتم** (أمرُ المالك ٢٠/١٢) — ويُمحى بإعادة الفتح */
  status_note: string | null;
  /** **حالُ المفتوح بكلمة** (أمرُ المالك ١/١/٢٠٢٧): `null` جديد · قيد الإصلاح · أُصلح وتحت المراقبة */
  stage: "fixing" | "watching" | null;
  stage_note: string | null;
  stage_build: number | null;
};

/** كم شخصاً أصاب اليوم وعلى أيِّ نسخ — و`passed`: كم جديداً مرّ على نسخةٍ فيها الإصلاح بلا تكرار */
export type ErrorToday = { group_id: string; people_today: number; releases: string[]; passed: number | null };

/** **من حدّث من الكباتن ومن بقي** (أمرُ المالك ١/١/٢٠٢٧) */
/** **الإجبارُ لتطبيقٍ في دولة** (أمرُ المالك ١/١/٢٠٢٧ مساءً) — و`unseen`: من لا تبلغه صفحةٌ فيصله إشعارٌ كلَّ يوم */
export type UpdatePerson = { user_id: string; name: string; phone: string; build: number | null; last_seen_at: string | null; sees: boolean };
export type UpdateForce = { app: "rider" | "driver"; on: boolean; minimum: number; updated: number; remaining: number; unseen: number; rows: UpdatePerson[] };

export type CaptainVersionRow = {
  driver_id: string;
  name: string;
  phone: string;
  build: number | null;
  state: "update_screen" | "call";
  last_seen_at: string | null;
  city: string | null;
  online: boolean;
};
export type CaptainVersions = { minimum: number | null; updated: number; remaining: number; rows: CaptainVersionRow[]; online_now: number; online_yesterday: number };

export type ErrorEventRow = {
  id: string;
  platform: ErrorPlatform;
  os_version: string | null;
  release: string | null;
  channel: string | null;
  route: string | null;
  name: string;
  message: string;
  stack: string | null;
  component_stack: string | null;
  breadcrumbs: Record<string, unknown>[] | null;
  device_hash: string;
  online: boolean;
  repeat: number;
  request_id: string | null;
  user_reported: boolean;
  note: string | null;
  occurred_at: string;
  received_at: string;
};

export type ErrorSummary = {
  open: number;
  new_24h: number;
  regressed_24h: number;
  devices_24h: number;
  devices_prev_24h: number;
  reported_open: number;
  oldest_reported_at: string | null;
};

/** منحنى مجموعةٍ — **دلوٌ لكلِّ ساعةٍ بلا ثقوب**. */
export type ErrorTrend = {
  group_id: string;
  hours: number;
  buckets: number[];
};

export type ErrorGroupDetail = ErrorGroupRow & {
  latest: ErrorEventRow | null;
};

// ------------------------------------------------ المرافقُ الحيويّة (§٦٣-ج/٢)

/** صنفُ المرفق — مرآةُ `FACILITY_AIRPORT` في الخلفية، **والمطارُ وحدَه اليوم** (قيدُ `facility_kind_valid` في القاعدة). */
export type FacilityKind = "airport";

/** **نقطةٌ بترتيب GeoJSON** — `[lng, lat]` لا العكس، كخطوط المسار في هذا المشروع. */
export type LngLat = [number, number];

/** مرفقٌ كما تنشره اللوحة (`FacilityOut`). **ولا حذفَ له**: يُطفأ ولا يُمحى — رحلاتٌ قديمةٌ تشير إليه. */
export interface Facility {
  id: string;
  country_code: CountryCode;
  kind: FacilityKind;
  name: string;
  /** المضلّعُ `[[lng, lat], …]` **بلا النقطة المكرَّرة في آخره** — والخلفيةُ هي التي تُغلق الحلقة. */
  area: LngLat[];
  /** **رسمُ الكبتن بعملة السوق** — نصٌّ بثلاث خاناتٍ كأيِّ مال (`NUMERIC(12,3)`)، وصفرٌ لا يُطبَّق. */
  fee: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// ------------------------------------------------ الأماكن (§٧١-د/١٤)

/** **مرآةُ `MAP_PLACE_CATEGORIES`** في الخلفية. */
export type MapPlaceCategory =
  | "market"
  | "shop"
  | "mall"
  | "mosque"
  | "church"
  | "hospital"
  | "clinic"
  | "school"
  | "university"
  | "hotel"
  | "restaurant"
  | "landmark"
  | "government"
  | "station"
  | "neighborhood"
  | "street"
  | "other"
  | "airport"
  | "pickup";

/** **نتيجةُ بحث الأماكن** — مرآةُ `PlaceResultOut` في الخلفية (`routers/place_search.py`). */
export interface PanelPlaceResult {
  id: string;
  source: "saved" | "recent" | "taxo" | "learned" | "google" | "open" | "mapbox";
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  place_id: string | null;
  distance_m: number | null;
}

export interface PanelPlaceSearch {
  items: PanelPlaceResult[];
  /** «open» ⇐ `attribution_text` تحت القائمة (شرطُ ODbL) */
  attribution: "google" | "open" | "mapbox" | null;
  attribution_text: string | null;
}

/** **«أماكن بلا اسم عربي»** (SPEC §١٠٩-ب) — مكانٌ على الخريطة بلا اسمٍ عربيٍّ في أيِّ مصدرٍ مفتوح */
export interface MissingArabicPlace {
  okey: string;
  city: string;
  name: string;
  tag: string;
  /** فئةُ المكان (`hospital`…) — `null` من خدمةٍ أقدم */
  cat?: string | null;
  lat: number;
  lng: number;
}

export interface MissingArabicPage {
  /** `false` ⇐ فهرسُ الخادم أقدمُ من القائمة */
  built: boolean;
  cities: { city: string; count: number }[];
  /** **أعدادُ الفئات بترتيب الأهمّيّة** (أمرُ المالك ٢٠٢٦-١١-٢٠ الثاني، البند ٤) — داخل المدينة المختارة */
  cats?: { cat: string; count: number }[];
  total: number;
  items: MissingArabicPlace[];
}

/** اسمٌ عربيٌّ كتبه المشرف — يُرسم في التطبيقين فوق اسم المربّع */
export interface MapNameFix {
  okey: string;
  country_code: CountryCode;
  name_ar: string;
  original_name: string;
  city: string;
  updated_at: string;
}

export interface MapPlace {
  id: string;
  country_code: CountryCode;
  name_ar: string;
  name_en: string | null;
  category: MapPlaceCategory;
  lat: number;
  lng: number;
  /** **الإخفاءُ هو الإيقاف** — لا يُرسم ولا يُبحث، ويبقى في القائمة. */
  is_hidden: boolean;
  /** **أسماءٌ أخرى يُكتب بها** («ستي مول» = «سيتي مول») — للبحث وحدَه. */
  aliases: string[];
  /** **`owner` أضفتَه بيدك** (يُرسم ويتقدّم البحث) — **`osm` مستوردٌ من OpenStreetMap** للبحث، يُراجَع ويُعدَّل ويُخفى. */
  source: "owner" | "osm";
  /** أصلُ المستورد في OSM — «node/123» */
  osm_ref: string | null;
  created_at: string;
  updated_at: string;
}

// ------------------------------------------------ بين المدن (§٦٣-ج/٧)

/** **مسارٌ بين مدينتين** كما تنشره اللوحة (`RouteOut`) — بنقطتي تجمّعٍ بأسمائهما وإحداثيّاتهما، **وسعرا السيارة والمقعد نصّاً بثلاث
 *  خانات**. **والسعران يُجمَّدان على الرحلة لحظةَ يعلنها الكبتن** — فتعديلُهما يحكم ما يُعلن بعده. **ولا حذفَ له**: يُطفأ ولا يُمحى. */
export interface IntercityRoute {
  id: string;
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
}

/** **تصريحُ «بين المدن»** (`PermitOut`) — يمنحه مشرفٌ بعد فحص المركبة لمركبةٍ بعينها، **ويسقط وحدَه بانتهاء التأمين**، ويُسحب بيده
 *  (`revoked_at`) — **لا يُحذف**. */
/** **ساعاتُ عمل الكبتن** (§٦٢-ج/٣٧، §٦٤-ج) — دقائقُ اتصالٍ لا موقع. و`enabled` مطفأً: الأصفارُ «لم يُقَس» لا «لم يعمل». */
export interface DriverActivity {
  enabled: boolean;
  today_minutes: number;
  week_minutes: number;
  month_minutes: number;
  days: { day: string; minutes: number }[];
  months: { month: string; minutes: number }[];
}

export interface IntercityPermit {
  id: string;
  driver_id: string;
  vehicle_id: string;
  seats: number;
  /** «YYYY-MM-DD» — يومٌ لا لحظة. */
  insurance_expires_on: string;
  revoked_at: string | null;
}

// ------------------------------------------- الملخّصاتُ المالية (SPEC §٦٥-د)
//
// **مرايا تعدادات `services/finance_summary.py` بأسمائها** — فيقابلها `check:enum-coverage` عضواً عضواً. **والفترةُ حرفيّةٌ هناك لا
// تعداد** (`FinancePeriod = Literal[…]`، كبابِ «التقارير»): `today` عضواً في تعدادٍ كان سيجعل اتحادَ عرضٍ في التطبيقين مخلوطاً.

export type FinancePeriod = "today" | "week" | "month" | "custom";
export type FinanceUserType = "rider" | "driver";
export type FinanceMethod = "cash" | "cliq" | "card" | "wallet";
export type FinanceStatus = "confirmed" | "unconfirmed" | "disputed";
export type FinanceRowSource = "ledger" | "payment" | "debt" | "subscription" | "charge" | "position" | "ride_fee";
export type FinanceView = "summary" | "users" | "transactions";

/** ما يُرسل مع كلِّ نداء — **والغائبُ «الكلّ»**؛ والتاريخان للفترة المخصَّصة وحدَها («YYYY-MM-DD» بيوم السوق). */
export interface FinanceQuery {
  country_code: CountryCode;
  period: FinancePeriod;
  from_date?: string;
  to_date?: string;
  user_type?: FinanceUserType;
  method?: FinanceMethod;
  status?: FinanceStatus;
}

export interface FinanceBreakdownLine {
  key: string;
  label: string;
  amount: string;
  count: number;
}

/** **مجموعٌ واحد كما حسبته الخلفية** — الرقمُ والعددُ ومن وراءه، **وتعريفُه نصّاً** فلا يُخترع في الشاشة. */
export interface FinanceMetric {
  key: string;
  label: string;
  definition: string;
  unit: string;
  /** **رصيدٌ الآن** لا حركةُ فترة — الفترةُ لا تنطبق عليه */
  stock: boolean;
  warn: boolean;
  /** **أينطبق المرشِّحُ عليه؟** — وإلا يُرسم «لا ينطبق» بعلّته لا صفراً */
  applicable: boolean;
  reason: string | null;
  amount: string;
  count: number;
  users: number;
  breakdown: FinanceBreakdownLine[];
}

export interface FinanceGroup {
  key: string;
  title: string;
  layout: string;
  metrics: FinanceMetric[];
}

export interface FinanceDifference {
  key: string;
  label: string;
  page_amount: string;
  ledger_amount: string;
  difference_amount: string;
}

export interface FinanceReconciliation {
  reconciled: boolean;
  checked_at: string;
  checks: number;
  differences: FinanceDifference[];
}

export interface FinanceWindow {
  country_code: CountryCode;
  currency: Currency;
  period: FinancePeriod;
  from_at: string;
  to_at: string;
  timezone: string;
  filters: {
    user_type: FinanceUserType | null;
    method: FinanceMethod | null;
    status: FinanceStatus | null;
  };
}

export interface FinanceSummary {
  window: FinanceWindow;
  groups: FinanceGroup[];
  reconciliation: FinanceReconciliation;
}

export interface FinanceUserRow {
  user_id: string | null;
  /** `drivers.id` لفتح ملفِّ الكبتن — والراكبُ بـ`user_id` */
  driver_id: string | null;
  name: string | null;
  phone_masked: string | null;
  role: FinanceUserType;
  role_label: string;
  count: number;
  amount: string;
}

export interface FinanceTransactionRow {
  ref_id: string;
  occurred_at: string;
  user_id: string | null;
  driver_id: string | null;
  name: string | null;
  role: FinanceUserType;
  role_label: string;
  source: FinanceRowSource;
  kind: string;
  kind_label: string;
  method: string | null;
  method_label: string | null;
  status: string | null;
  status_label: string | null;
  amount: string;
  ride_id: string | null;
}

export interface FinanceUsersPage {
  window: FinanceWindow;
  metric: FinanceMetric;
  total: number;
  limit: number;
  offset: number;
  rows: FinanceUserRow[];
}

export interface FinanceTransactionsPage {
  window: FinanceWindow;
  metric: FinanceMetric;
  total: number;
  limit: number;
  offset: number;
  rows: FinanceTransactionRow[];
}

// ═════════════════════════ محادثاتُ الرحلات ومكالماتُها (SPEC §٦٦) — مرايا `schemas/trip_chat.py` و`schemas/ride_call.py`
//
// **الأسماءُ وحدَها لا الأرقام** — ما يحتاجه من يعالج بلاغاً. **والقراءةُ بصلاحيةٍ مستقلّةٍ لا يملكها أحدٌ افتراضاً**
// (`trip_chats.read`)، **والاستماعُ بأخرى** (`call_recordings.listen`) — وكلُّ فتحٍ وكلُّ استماعٍ سطرٌ في التدقيق.

/** أسبابُ البلاغ الأربعةُ المُقَرّة — مرآةُ `RideMessageReportReason`. */
export type ChatReportReason = "abuse" | "harassment" | "fraud" | "other";
/** **مفتوحٌ يُبقي محادثتَه، ومعالَجٌ يُطلق عدّادَ حذفها** — مرآةُ `RideMessageReportStatus`. */
export type ChatReportStatus = "open" | "handled";

export interface AdminChatMessage {
  id: string;
  sender_role: "rider" | "driver";
  sender_id: string | null;
  sender_name: string | null;
  body: string;
  created_at: string;
  read_at: string | null;
  /** بلاغاتٌ مفتوحةٌ على هذه الرسالة */
  open_reports: number;
}

export interface AdminChatThread {
  ride_id: string;
  country_code: CountryCode;
  status: RideStatus;
  rider_id: string;
  rider_name: string | null;
  driver_user_id: string | null;
  driver_name: string | null;
  messages: AdminChatMessage[];
}

export interface AdminReportedMessage {
  id: string;
  body: string;
  sender_role: "rider" | "driver";
  sender_id: string | null;
  sender_name: string | null;
  created_at: string;
}

/** **صفُّ «غرف المحادثة»** (بندُ اللوحة ٧) — رحلةٌ فيها رسائل، بلا نصّ: النصُّ بفتح الغرفة. */
export interface AdminChatRoom {
  ride_id: string;
  country_code: CountryCode;
  status: RideStatus;
  rider_name: string | null;
  driver_name: string | null;
  message_count: number;
  last_message_at: string;
  open_reports: number;
}

/** **صفُّ «الرسائل المبلَّغ عنها»** — الرسالةُ ومرسلُها، ومن أبلغ، والسبب، والرحلة، والحال. */
export interface AdminChatReport {
  id: string;
  status: ChatReportStatus;
  reason: ChatReportReason;
  note: string | null;
  created_at: string;
  ride_id: string;
  country_code: CountryCode;
  message: AdminReportedMessage;
  reporter_id: string | null;
  reporter_name: string | null;
  reporter_role: "rider" | "driver" | null;
  handled_at: string | null;
  handled_by_name: string | null;
  handled_note: string | null;
}

/** **سجلُّ مكالمةٍ للّوحة — بياناتٌ وصفيّةٌ وحدَها** (`AdminCallOut`): من اتصل بمن، ومتى، وكم، وكيف انتهت، وهل سُجّلت. */
export interface AdminCall {
  id: string;
  caller_role: "rider" | "driver";
  caller_name: string | null;
  callee_name: string | null;
  status: "ringing" | "active" | "ended";
  started_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  end_reason: "completed" | "declined" | "no_answer" | "failed" | "ride_ended" | "cancelled" | null;
  recorded: boolean;
  /** **أثمّة ملفٌّ يُستمع إليه الآن** — والاستماعُ بابٌ بصلاحيته وتدقيقه لا هذا الحقل */
  has_recording: boolean;
  recording_expires_at: string | null;
}

// ------------------------------------------------------------ نظامُ الدفع الجديد (SPEC §٧٣-هـ المرحلة ١)

/** **نوعُ طريقة الدفع** — الأربعةُ بأسماء المالك (`PaymentProviderKind`). */
export type PaymentProviderKind = "cash" | "bank_transfer" | "purchase_code" | "phone_number";

/** **الحالاتُ الخمس** (`PaymentRequestStatus`). */
export type PaymentRequestStatus = "pending" | "approved" | "rejected" | "refunded" | "cancelled";

/** **ما تُدفع له الدفعة** (`PaymentRequestPurpose`). */
export type PaymentRequestPurpose = "wallet_topup" | "subscription";

/** **طريقةُ دفعٍ في اللوحة** — مفعَّلةً وموقوفة، بحسابها ورمزها. */
export interface AdminPayMethod {
  id: string;
  kind: PaymentProviderKind;
  code: string;
  name: string;
  integration: string | null;
  enabled: boolean;
  for_topup: boolean;
  for_subscription: boolean;
  account_holder: string | null;
  account_number: string | null;
  bank_name: string | null;
  instructions: string | null;
  has_qr: boolean;
  sort_order: number;
  fee_bearer: GatewayFeeBearer;
  /** **مخفيّةٌ بسببٍ مكتوب** (SPEC §٨٧/١) — آليّاً بثلاث إخفاقاتٍ متتالية أو بيد المالك؛ ويعيدها المالكُ وحدَه */
  hidden_reason: string | null;
  hidden_at: string | null;
  hidden_auto: boolean;
  /** **الإخفاقاتُ المتتاليةُ الآن** عند الوسيط */
  failure_streak: number;
  /** **حدّا الدفعة الواحدة** — `null` بلا حدّ */
  min_amount?: string | null;
  max_amount?: string | null;
}

// ------------------------------------------------------------ الدفعُ بالبطاقة المصرفية (NOWPayments، ٢٠٢٦-١١-١١)

export interface CardPayCountry {
  country_code: CountryCode;
  /** **مقفلةٌ في الخادم** — لا تُشعَل من هنا (الجزائرُ وليبيا) */
  locked: boolean;
  enabled: boolean;
}

export interface CardPayOverview {
  countries: CardPayCountry[];
  keys_entered: boolean;
  contract_active: boolean;
  /** **جاهزٌ للكبتن** — عقدٌ مفعَّلٌ بمفتاحيه؛ وإلا فالطريقةُ مخفيّةٌ تلقائيّاً */
  ready: boolean;
  sandbox: boolean;
  usd_per_jod: string | null;
  daily_cap: string | null;
  today_total: string;
  webhook_url: string;
  partner: string | null;
  partner_fee: string | null;
  method: AdminPayMethod | null;
  requests: CardPayRequest[];
}

/** **دفعةُ بطاقةٍ في قائمة المالك** — المستحقُّ · خصمُ البطاقة · ما وصل · الرسمُ الذي تحمّلته TAXO (كلُّها من الخلفية) */
export interface CardPayRequest extends AdminPaymentRequest {
  card_charge_usd: string | null;
  taxo_fee_usd: string | null;
  taxo_fee: string | null;
}

export interface CardPayLimits {
  min_amount: string | null;
  max_amount: string | null;
  daily_cap: string | null;
  usd_per_jod: string | null;
}

/** **ما يقوله NOWPayments الآن عن دفعة** — قراءةٌ لا تكتب شيئاً */
export interface CardPayLive {
  external_id: string;
  status: string | null;
  price: string | null;
  paid: string | null;
  received: string | null;
}

// ------------------------------------------------------------ حمايةُ الدفع (SPEC §٨٧)

export interface MethodWindow {
  opened: number;
  paid: number;
  failed: number;
  cancelled: number;
  pending: number;
  processing: number;
  /** **من المحسوم** بالمئة — `null` حين لا محسوم */
  success_rate: number | null;
}

export type HealthWindow = "today" | "week" | "month";

export interface MethodHealth {
  id: string;
  name: string;
  code: string;
  integration: string | null;
  enabled: boolean;
  hidden_reason: string | null;
  hidden_at: string | null;
  hidden_auto: boolean;
  gateway_down: boolean;
  failure_streak: number;
  windows: Record<HealthWindow, MethodWindow>;
}

export interface PaymentHealth {
  country_code: CountryCode;
  streak_limit: number;
  methods: MethodHealth[];
}

export interface ReconciliationItem {
  kind: "credited_not_paid" | "paid_not_credited" | "processing" | "amount";
  request_id: string;
  ref: string;
  ours: string;
  theirs: string;
  amount: string;
  gateway_amount: string | null;
  created_at: string;
}

export interface GatewayReconciliation {
  id: string;
  integration: string;
  country_code: CountryCode;
  window_start: string;
  window_end: string;
  checked: number;
  matched: number;
  mismatched: number;
  unreachable: number;
  trigger: string;
  details: {
    items?: ReconciliationItem[];
    error?: string;
    ours?: { paid_count: number; paid_total: string };
    ledger?: { incoming_count?: number; incoming_total?: string; truncated?: boolean; error?: string };
  };
  created_at: string;
}

export interface LedgerEntry {
  id: string;
  created_at: string;
  direction: "in" | "out";
  amount: string;
  counterparty: string;
  memo: string;
  transaction_hash: string;
}

export interface GatewayLedger {
  account: string;
  asset_code: string;
  entries: LedgerEntry[];
  truncated: boolean;
}

export interface GatewayLedgerBalance {
  account: string;
  asset_code: string;
  balance: string;
  read_at: string;
}

/** **من يحمل رسومَ الوسيط الآليّ** (`GatewayFeeBearer`) — TAXO افتراضاً. */
export type GatewayFeeBearer = "taxo" | "user" | "split";

/** **حقولُ الإنشاء** — النوعُ والمعرّفُ والسوقُ لا تتغيّر بعده. */
export interface AdminPayMethodInput {
  name: string;
  enabled: boolean;
  for_topup: boolean;
  for_subscription: boolean;
  account_holder: string | null;
  account_number: string | null;
  bank_name: string | null;
  instructions: string | null;
  sort_order: number;
  fee_bearer: GatewayFeeBearer;
}

/** **طلبُ الدفع في طابور الموظّف الماليّ**. */
export interface AdminPaymentRequest {
  id: string;
  user_name: string | null;
  user_phone: string | null;
  owner_type: "rider" | "driver";
  currency: Currency;
  provider_name: string;
  purpose: PaymentRequestPurpose;
  amount: string;
  credited_amount: string | null;
  status: PaymentRequestStatus;
  reference: string | null;
  external_id: string | null;
  has_receipt: boolean;
  rejection_reason: string | null;
  cancel_reason: string | null;
  refund_reason: string | null;
  outcome_note: string | null;
  /** رمزُ البنك ورسالتُه الخامّة (§٨٥/٩) — للدعم في اللوحة وحدَها */
  gateway_code: string | null;
  gateway_message: string | null;
  transaction_id: string | null;
  subscription_id: string | null;
  reviewed_at: string | null;
  created_at: string;
}

// ------------------------------------------------------------ بطاقاتُ شحن TAXO (SPEC §٧٣-هـ المرحلة ٢)

/** **حالُ البطاقة** (`TaxoCardStatus`) — و«لم تبدأ» و«انتهت» تُشتقّان من نافذة الدفعة. */
export type TaxoCardStatus = "active" | "redeemed" | "cancelled";

/** **حالُ الدفعة** (`TaxoCardBatchStatus`). */
export type TaxoCardBatchStatus = "active" | "cancelled";

/** **متى يدفع المحلّ** (`CardShopPaymentMode`). */
export type CardShopPaymentMode = "before_receipt" | "after_sale";

export interface CardDenomination {
  id: string;
  amount: string;
  currency: Currency;
  is_active: boolean;
}

export interface CardShop {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  discount_percent: string;
  payment_mode: CardShopPaymentMode;
  is_active: boolean;
  notes: string | null;
}

export interface CardShopInput {
  name: string;
  phone: string | null;
  address: string | null;
  discount_percent: string;
  payment_mode: CardShopPaymentMode;
  notes: string | null;
}

/** **الدفعةُ بأرقامها من الخلفية** (§14) — والمستحقُّ من المحلّ بشرطه المجمَّد. */
export interface CardBatch {
  id: string;
  number: number;
  amount: string;
  currency: Currency;
  quantity: number;
  shop_name: string | null;
  discount_percent_at_issue: string;
  payment_mode_at_issue: CardShopPaymentMode | null;
  valid_from: string;
  expires_at: string;
  status: TaxoCardBatchStatus;
  cancel_reason: string | null;
  created_at: string;
  active: number;
  redeemed: number;
  cancelled: number;
  /** **غيرُ مستعملةٍ تعمل** و**منتهيةٌ لم تُستعمل** — مجموعُهما `active` (SPEC §١٠٠-أ/٢) */
  unused: number;
  expired: number;
  redeemed_amount: string;
  live_amount: string;
  due_amount: string;
  /** نوعُ الدفعة (§١٠٠-أ/٣) */
  kind?: "batch" | "gift" | "pos";
  /** **دفعةُ شركة** (§١٠٠-ب/٧) */
  buyer_company?: string | null;
  buyer_tax_number?: string | null;
  invoice_number?: string | null;
}

/** **الرموزُ هنا مرّةً واحدة** — ولا بابَ يعيدها. */
export interface CardBatchCreated {
  batch: CardBatch;
  codes: { serial: string; code: string }[];
}

export interface TaxoCardRow {
  id: string;
  serial: string;
  amount: string;
  currency: Currency;
  status: TaxoCardStatus;
  batch_number: number;
  redeemed_at: string | null;
  redeemed_by_name: string | null;
  cancel_reason: string | null;
  /** **الحالُ كما تُقرأ** — من نافذة الدفعة لحظةَ القراءة */
  state: TaxoCardState;
  /** **من باعها ومتى** (§١٠٠-ب/٤): نوعُ الدفعة ومحلُّها، ومن أصدرها ووقتُ إصدارها */
  batch_kind?: "batch" | "gift" | "pos";
  shop_name?: string | null;
  issued_by_name?: string | null;
  issued_at?: string | null;
}

/** **حالُ البطاقة المقروءة** (SPEC §١٠٠-أ/٢) — المخزَّنةُ ثلاث، و«منتهية» و«لم تبدأ» مشتقّتان */
export type TaxoCardState = "unused" | "redeemed" | "expired" | "cancelled" | "not_started";

export interface BatchCards {
  total: number;
  cards: TaxoCardRow[];
}

export interface CardShopReport {
  shop_id: string;
  shop_name: string;
  currency: Currency;
  batches: number;
  cards: number;
  redeemed: number;
  cancelled: number;
  redeemed_amount: string;
  live_amount: string;
  due_amount: string;
}

export interface CardGuessAlert {
  id: string;
  scope: string;
  user_name: string | null;
  user_phone: string | null;
  ip: string | null;
  attempts: number;
  created_at: string;
  reviewed_at: string | null;
}

export interface TaxoCardLimits {
  max_wrong_per_account: number;
  max_wrong_per_ip: number;
  window_minutes: number;
}

// ════════════════════════════════════════ «الدول» والحدود (SPEC §٧٤-أ/٢–٣)

/** **ظهورُ المغلقة في التسجيل** — مرآةُ `SignupDisplay` (`check:enums`): «قريباً» · «متوقفة» (البند ٥) · «مخفية» لا تُعرض. */
export type SignupDisplay = "soon" | "hidden" | "stopped" | "visible";

/** **صفُّ مُنتقي الدول في اللوحة** (البند ٥) — مرآةُ `SignupCountryRow`: كلُّ دولةٍ بحالها ومحاولاتِ ٣٠ يوماً. */
export interface SignupCountryRow {
  code: string;
  name: string;
  dial_code: string;
  state: SignupState;
  market: boolean;
  attempts_30d: number;
  /** **نصُّ «ظاهرة»** كما كتبه المشرف — `null` يُقال الافتراضيّ */
  visible_message: string | null;
  /** **«أعلمني فور الإطلاق»** — عددُ الأرقام المتروكة */
  interests: number;
}

export interface MarketRow {
  country_code: CountryCode;
  name: string;
  status: MarketStatus;
  signup_display: SignupDisplay;
  /** نصُّ «ظاهرة» كما كتبه المشرف */
  visible_message?: string | null;
  /** **ما ينقص للفتح** — فارغةٌ = جاهزة، وتُحسب عند كلِّ قراءة */
  readiness: string[];
  /** رحلاتٌ جاريةٌ الآن — تكتمل إن أُغلق السوق */
  active_rides: number;
  currency: Currency;
  currency_label: string;
  /** **الحدُّ الأدنى لعمر الكبتن الجديد** (SPEC §١٦١) — `null` = لا حدّ (الافتراض) */
  min_captain_age?: number | null;
}

export interface BorderAllowanceRow {
  id: string;
  user_id: string;
  name: string | null;
  phone: string | null;
  role: UserRole;
  country_code: CountryCode;
  is_test: boolean;
  reason: string;
  granted_at: string;
  granted_by_name: string | null;
}

/** **حسابُ تجربةٍ بسوقه ورصيده** (SPEC §٧٤-أ/١٠) — `GET /admin/test-accounts`. */
export interface TestAccountRow {
  id: string;
  name: string | null;
  phone: string | null;
  role: UserRole;
  country_code: CountryCode;
  currency: Currency;
  /** **رصيدُ التجربة الآن** بعملة سوقه */
  balance: string;
  /** **مبلغُ السوق** الذي تكمّل إليه إعادةُ الملء */
  target_amount: string;
  /** **دون مبلغ سوقه** — تقرّره الخلفية، فلا تقارن الواجهةُ مبلغين */
  refillable: boolean;
  twin_of: string | null;
  outside_allowed: boolean;
}

export interface TestAccounts {
  accounts: TestAccountRow[];
}

export interface Markets {
  countries: MarketRow[];
  borders_enforced: boolean;
  allowances: BorderAllowanceRow[];
}

// ════════════════════════════════════════ «مناطق التسعير» (SPEC §٧٤-أ/٥)

export interface ZoneRule {
  vehicle_category: VehicleCategory;
  base_fare: string;
  price_per_km: string;
  price_per_min: string;
  minimum_fare: string;
}

export interface PricingZone {
  id: string;
  country_code: CountryCode;
  code: string;
  name_ar: string;
  name_fr: string | null;
  /** **ما ضُمَّ إليها** — الولاياتُ الجديدةُ التي تتبعها حتى يبدأ عملُها */
  note: string | null;
  rugged: boolean;
  /** **نسبةٌ على سعر الرحلة، أو جدولُ أسعارٍ مستقلّ** */
  adjustment_mode: "percent" | "table";
  adjustment_percent: string;
  rules: ZoneRule[];
}

export interface PricingZones {
  zones: PricingZone[];
  /** مصدرُ الحدود — يُعرض تحت الخريطة (ODbL يشترط الإسناد) */
  attribution: string | null;
}

/** **حدُّ مدينةٍ أو محافظةٍ للإحصاءات** (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣) — لا أثرَ له في سعرٍ ولا توزيعٍ ولا نطاق */
export interface CityBoundary {
  id: string;
  country_code: CountryCode;
  code: string;
  name_ar: string;
  name_en: string | null;
  kind: "governorate" | "city";
  /** المدينةُ التي تُعدّ لها طلباتُ الحدّ — وبلا مدينةٍ لا يُعدّ */
  city_id: string | null;
  city_name: string | null;
  is_hidden: boolean;
  source: "osm" | "owner";
}

export interface CityBoundaries {
  boundaries: CityBoundary[];
  cities: Array<{ id: string; name_ar: string; governorate: string }>;
  attribution: string | null;
}

// ════════════════════════════════════════ «المالية العامة» (SPEC §٧٤-أ/٩)

/** **سعرُ صرفٍ تضعه الإدارة** — وحداتٌ من العملة المرجعيّة لوحدةٍ واحدةٍ من عملة السوق، بتاريخ ضبطه. */
export interface ExchangeRateRow {
  currency: Currency;
  rate: string;
  set_at: string;
}

export interface ExchangeRates {
  reference: string | null;
  rates: ExchangeRateRow[];
  note: string;
}

export interface FinanceCombinedMetric {
  key: string;
  label: string;
  /** **نصٌّ بخانتين** بالعملة المرجعيّة — `null` حين نقص سعرُ عملةٍ لها مبلغ (`missing` يسمّيها) */
  approx_value: string | null;
  missing: Currency[];
}

export interface FinanceCombined {
  reference: string;
  /** «تقريبي — بسعر صرف تضعه الإدارة» — من الخلفية حرفاً */
  note: string;
  rates: ExchangeRateRow[];
  metrics: FinanceCombinedMetric[];
}

export interface FinanceOverview {
  /** **كلُّ دولةٍ بصفحتها نفسِها** — بانٍ واحدٌ مع «مالية الدولة» */
  countries: FinanceSummary[];
  /** حكمٌ واحدٌ: كلُّ دولةٍ تطابق دفترَها */
  reconciled: boolean;
  combined: FinanceCombined | null;
}

export type FinanceOverviewQuery = Omit<FinanceQuery, "country_code">;

/** **وسيطُ بطاقاتٍ في السوق** (SPEC §٧٤-ي/٧): ما دخل عبره من الدفتر، **وما يقول إنه عنده لـTAXO الآن** — لا يُجمعان. */
export interface FinanceGateway {
  integration: string;
  label: string;
  currency: Currency;
  /** عقدٌ بوضع التجربة — رصيدُه رصيدُ تجربةٍ لا مال */
  test_mode: boolean;
  received_amount: string;
  received_count: number;
  /** رسومُ الوسيط على ما دخل: ما حملته TAXO، وما حمله الدافعون (SPEC §٧٤-ك/١) */
  fees_taxo_amount: string;
  fees_payer_amount: string;
  balance: string | null;
  ready_amount: string | null;
  on_hold_amount: string | null;
  read_at: string | null;
  note: string | null;
}

export interface FinanceGateways {
  country_code: CountryCode;
  currency: Currency;
  gateways: FinanceGateway[];
}


// ═════════════════════════ إشعاراتُ المالك (SPEC §٨١) — مرايا `schemas/admin_alerts.py`

/** **مجموعةُ العرض** كما سمّاها المالك — مرشِّحُ «النوع» في القائمة. */
export type AlertCategory = "accounts" | "money" | "rides" | "support";
/** **فئةُ الصوت والقناة** — منها الأيقونةُ واللونُ والصوتُ وقناةُ أندرويد. */
export type AlertTone = "money_in" | "money_out" | "account" | "problem" | "ride" | "feedback";
export type AlertChannel = "panel" | "web" | "phone";

export interface AdminAlert {
  id: string;
  kind: string;
  category: AlertCategory;
  tone: AlertTone;
  country_code: CountryCode | null;
  count: number;
  amount: string | null;
  currency: Currency | null;
  /** **السجلُّ الذي يُفتح** — والمسارُ يُشتقّ هنا (`lib/alerts.ts → recordPath`)، **ولا يصل مسارٌ من الخادم** */
  record_type: string | null;
  record_id: string | null;
  data: Record<string, unknown>;
  /** **السطرُ كما على شاشة القفل** — نوعٌ وسوقٌ ومبلغٌ بلا اسمٍ ولا رقم */
  title: string;
  body: string;
  created_at: string;
  last_event_at: string;
  read: boolean;
}

export interface AlertPage {
  items: AdminAlert[];
  unread: number;
}

export interface AlertSummary {
  unread: number;
  latest: AdminAlert[];
}

export interface AlertKindSpec {
  kind: string;
  category: AlertCategory;
  tone: AlertTone;
  label: string;
  plural: string;
}

export interface AlertCatalog {
  kinds: AlertKindSpec[];
  categories: { key: AlertCategory; label: string }[];
  tones: { key: AlertTone; label: string }[];
  channels: AlertChannel[];
}

export interface AlertSettings {
  kinds: Record<string, Record<AlertChannel, boolean>>;
  sounds: Record<AlertTone, boolean>;
}

/** **سطرُ كلِّ نوعٍ كما يصل الهاتف** — من `tray_text` في الخادم نفسِها، لصفحة المعاينة */
export interface AlertSample {
  kind: string;
  category: AlertCategory;
  tone: AlertTone;
  count: number;
  title: string;
  body: string;
}

export interface AlertTestResult {
  title: string;
  body: string;
  web: number;
  phone: number;
  failed: number;
}

// ------------------------------------------------------------ تحويلُ BaridiMob بمراجعة (SPEC §٨٢-ب)

/** **طلبُ تحويلٍ في صفحة المراجعة** — ومن صاحبه اسمُه الأوّلُ وهاتفٌ مقنَّعٌ لا غير (§٨٢-ب/٥). */
export interface AdminTransfer {
  id: string;
  public_ref: string;
  country_code: CountryCode;
  currency: Currency;
  purpose: PaymentRequestPurpose;
  amount: string;
  credited_amount: string | null;
  status: PaymentRequestStatus;
  reference: string | null;
  transfer_date: string | null;
  created_at: string;
  reviewed_at: string | null;
  /** **من حسم** — «reviewer» أو «owner» أو «staff»؛ لا اسمُ إنسان */
  reviewed_by: string | null;
  rejection_reason: string | null;
  has_receipt: boolean;
  receipt_content_type: string | null;
  first_name: string;
  masked_phone: string;
}

/** **بطاقةُ المالك** — `configured` مكتملةٌ لتُشعل، و`enabled` ظاهرةٌ للناس. */
export interface TransferSettings {
  exists: boolean;
  configured: boolean;
  enabled: boolean;
  account_number: string | null;
  account_holder: string | null;
  account_holder_latin: string | null;
  min_amount: string | null;
  max_amount: string | null;
  currency: Currency;
}

export interface TransferReviewer {
  id: string;
  name: string;
  username: string | null;
  is_blocked: boolean;
  has_factor: boolean;
  must_change_password: boolean;
  created_at: string;
}

// ------------------------------------------------- قناةُ فيسبوك (SPEC §٩٤/٢)

export type FacebookPostStatus =
  | "pending_review"
  | "changes_requested"
  | "approved"
  | "scheduled"
  | "published"
  | "rejected"
  | "failed";

export interface FacebookPost {
  id: string;
  title: string;
  caption: string;
  lang: "ar" | "fr" | "dz" | "en";
  kind: "photo" | "carousel" | "video";
  status: FacebookPostStatus;
  group_key: string | null;
  scheduled_at: string | null;
  media_count: number;
  media_types: ("image" | "video")[];
  preview_url: string | null;
  review_note: string | null;
  reviewed_at: string | null;
  fb_post_id: string | null;
  permalink: string | null;
  published_at: string | null;
  last_error: string | null;
  stats: { reactions?: number; comments?: number; shares?: number };
  created_at: string;
}

export interface FacebookPostRequest {
  id: string;
  body: string;
  count: number | null;
  status: "open" | "done";
  answer: string | null;
  created_at: string;
}

export interface FacebookReport {
  by_status: Partial<Record<FacebookPostStatus, number>>;
  published_this_week: number;
  upcoming: number;
  totals: { reactions: number; comments: number; shares: number };
  top: { id: string; title: string; permalink: string | null; stats: FacebookPost["stats"] }[];
  page: { name?: string; username?: string; followers_count?: number; fan_count?: number; link?: string } | null;
  page_error: string | null;
}

// ------------------------------------------------- «الإحصاءات» (`design/SITE-STATS.md`) — مجاميعُ يوميّة بلا IP ولا كوكي

export type StatsApp = "rider" | "driver";
export type StatsWindow = "today" | "week" | "month" | "all";

export interface SiteStatsReport {
  today: string;
  summary: Record<StatsApp, Record<StatsWindow, { site: number; play: number; total: number }>>;
  /** «all» بلا فريدين: الفريدُ يُعدّ في يومٍ وأسبوعٍ وشهرٍ وحدَها */
  visits: Record<StatsWindow, { views: number; uniques: number | null }>;
  site_daily: { day: string; views: number; uniques: number }[];
  top_pages: { key: string; count: number }[];
  top_sources: { key: string; count: number }[];
  site_countries: { key: string; count: number }[];
  downloads_daily: { day: string; app: StatsApp; downloads: number; clicks: number }[];
  download_countries: { key: string; count: number }[];
  play_daily: { day: string; app: StatsApp; installs: number; uninstalls: number; active_devices: number }[];
  play_countries: { key: string; count: number }[];
  /** **محاولاتُ التسجيل في الدول غيرِ النشطة** (البند ٥) — عددٌ لكلِّ دولة، بلا رقم */
  signup_attempts: { key: string; count: number }[];
  play_last_import: { ran_at: string; status: string; rows: number; error: string | null } | null;
  play_last_day: string | null;
  since: { site: string | null; downloads: string | null; play: string | null };
}

/** `GET /admin/emergencies/unopened` */
export interface UnopenedEmergencies {
  count: number;
  latest_at: string | null;
}

/** **الطوارئ** (البند ٧، ٢٠٢٦-١١-١٠) — `GET /admin/emergencies`. */
export interface EmergencyParty {
  name: string;
  phone: string | null;
}

export interface EmergencyRow {
  id: string;
  status: "open" | "handled";
  role: "rider" | "driver";
  country_code: CountryCode;
  created_at: string;
  reporter: EmergencyParty;
  ride_id: string | null;
  ride_status: RideStatus | null;
  rider: EmergencyParty | null;
  driver: EmergencyParty | null;
  plate_number: string | null;
  pickup_address: string | null;
  dropoff_address: string | null;
  lat: number | null;
  lng: number | null;
  live_lat: number | null;
  live_lng: number | null;
  handled_at: string | null;
  handled_by_name: string | null;
  note: string | null;
  /** `null` لم يفتحها أحدٌ بعد */
  opened_at: string | null;
}

/** **أرقامُ التواصل لكلِّ دولة** (البندان ٧ و٨) — `GET/PUT /admin/support-settings/{country}`. */
export interface SupportContacts {
  country_code: CountryCode;
  emergency_number: string | null;
  whatsapp_number: string | null;
}

/** **درجةُ جودة الكبتن** (البند ٣) — الأوزانُ والمفتاحُ لكلِّ دولة؛ والمطفأُ يُحسب ولا يؤثّر. */
/** إعدادُ «طلب قريب» لدولة — والنصُّ ما يصل الكابتنَ فعلاً (المعتمدُ حيث لم يُعدَّل) */
/** **«نطاق الكباتن»** (أمرُ المالك ٣٠/١٢) — الدوائرُ الثلاثُ ونطاقُ غير المتّصلين، والمتّصلون الآن وطلباتُ اليوم بلا كابتن */
export interface CaptainRange {
  country_code: CountryCode;
  search_radius_km: number;
  expanded_radius_km: number;
  max_radius_km: number;
  gendered_wait_radius_km: number;
  offline_radius_km: number;
  offline_enabled: boolean;
  online_captains: number;
  no_captain_today: number;
  requests_today: number;
  found_today: number;
  /** انتهى بحثُها أو ألغاها صاحبُها وهو ينتظر */
  without_today: number;
  /** طلباتٌ انتهى بحثُها وكان كابتنٌ يصلح لها خارج النطاق، وأقربُ أولئك */
  outside_today: number;
  outside_nearest_km: number | null;
  last_change: { at: string; by: string | null; changes: Record<string, { before: number; after: number }> } | null;
}

export type CaptainRangeUpdate = Pick<CaptainRange, "search_radius_km" | "expanded_radius_km" | "max_radius_km" | "offline_radius_km">;

export interface NearbySetting {
  country_code: CountryCode;
  enabled: boolean;
  radius_km: number;
  spot_max_age_hours: number;
  distance_fresh_minutes: number;
  wait_seconds: number;
  extra_search_seconds: number;
  batch_size: number;
  daily_limit: number;
  gap_minutes: number;
  quiet_from: number;
  quiet_to: number;
  ignored_streak: number;
  ignored_daily_limit: number;
  title: string;
  body: string;
  scheduled_title: string;
  scheduled_body: string;
  last_line: string;
}

export interface NearbyReport {
  days: number;
  sent: number;
  opened: number;
  accepted: number;
  not_now: number;
  taken: number;
  cancelled: number;
  far: number;
  rides: number;
  captains: number;
}

export interface QualitySetting {
  country_code: CountryCode;
  enabled: boolean;
  w_acceptance: number;
  w_cancellation: number;
  w_rating: number;
  w_complaints: number;
  w_completed: number;
  dispatch_bonus_m: number;
  warn_below: number;
}

export interface DriverQuality {
  score: number;
  enabled: boolean;
  parts: Record<string, number>;
  counts: Record<string, number | null>;
  history: { day: string; score: number }[];
}

/** **التذاكر** (البندان ٨ و٩) — محادثةُ الدعم و«نسيت شيئاً» والشكوى بجدولٍ واحد. */
export type TicketKind = "support" | "lost_item" | "complaint";
export type TicketStatus = "open" | "in_review" | "resolved" | "rejected";
export type ComplaintCategory = "behavior" | "vehicle" | "route" | "fare" | "safety" | "other";

export interface TicketMessage {
  id: string;
  author_role: "user" | "party" | "staff";
  body: string;
  created_at: string;
}

export interface AdminTicket {
  id: string;
  kind: TicketKind;
  status: TicketStatus;
  category: ComplaintCategory | null;
  app: "rider" | "driver";
  country_code: string;
  ride_id: string | null;
  user_id: string;
  user_name: string | null;
  against_user_id: string | null;
  against_name: string | null;
  needs_staff: boolean;
  decision_reason: string | null;
  handled_at: string | null;
  has_photo: boolean;
  created_at: string;
  last_message_at: string;
}

export interface AdminTicketDetail extends AdminTicket {
  messages: TicketMessage[];
  account: {
    name: string;
    phone: string | null;
    roles: string[];
    created_at: string;
    rides: { id: string; status: string; created_at: string }[];
  };
}

export interface AdminTicketPage {
  items: AdminTicket[];
  total: number;
  waiting: number;
}

export interface TicketStats {
  days: number;
  by_kind: { kind: TicketKind; status: TicketStatus; count: number }[];
  by_category: { category: ComplaintCategory; count: number }[];
  drivers: { user_id: string; name: string; complaints: number }[];
}

/** **هدفُ كبتنٍ بمكافأة** (البند ١٦، §٩٧/١٦) — المصروفُ وعددُ المكافآت من الخلفية، **ولا حسابَ مالٍ هنا**. */
export interface DriverGoal {
  id: string;
  country_code: CountryCode;
  title: string;
  description: string | null;
  target: number;
  starts_at: string;
  ends_at: string;
  reward_amount: string;
  budget_cap: string;
  is_active: boolean;
  spent: string;
  awards: number;
}

/** **حالُ تجربة الأسعار** (البند ٤، §٩٧/٤) — مرآةُ `PriceExperimentStatus` */
export type PriceExperimentStatus = "draft" | "running" | "stopped" | "applied" | "cancelled";
/** **ذراعُ الراكب** — مرآةُ `PriceExperimentArm` */
export type PriceExperimentArm = "test" | "control";

/** **تجربةُ أسعار** — الأرقامُ والنسبُ كلُّها من الخلفية، **ولا حسابَ هنا**. */
export interface PriceExperiment {
  id: string;
  country_code: CountryCode;
  name: string;
  adjust_percent: string;
  share_percent: number;
  days: number;
  center_lat: number | null;
  center_lng: number | null;
  radius_km: string | null;
  status: PriceExperimentStatus;
  started_at: string | null;
  ends_at: string | null;
  stopped_at: string | null;
  decided_at: string | null;
  expired: boolean;
  can_apply: boolean;
  arms: {
    arm: PriceExperimentArm;
    requests: number;
    completed: number;
    cancelled: number;
    fares: string;
    commission: string;
    captains: string;
    completion_percent: number | null;
    cancel_percent: number | null;
    average_fare: string | null;
  }[];
}

/** **من يتحمّل خصمَ اشتراك الراكب** — مرآةُ `RiderPlanBearer` */
export type RiderPlanBearer = "taxo" | "captain";

/** **خطّةُ اشتراك الراكب** (البند ١٣، §٩٧/١٣) — والمشتركون والإيرادُ والخصمُ من الخلفية. */
export interface RiderPlan {
  id: string;
  country_code: CountryCode;
  name: string;
  days: number;
  price: string;
  discount_percent: string;
  per_ride_cap: string;
  monthly_cap: string;
  terms: string | null;
  bearer: RiderPlanBearer;
  is_active: boolean;
  active_subscribers: number;
  revenue: string;
  discounts: string;
}

/** **قاعدةُ الولاء** (البند ١٤، §٩٧/١٤) — والأرقامُ الثلاثةُ الأخيرةُ من الخلفية. */
export interface LoyaltyRule {
  country_code: CountryCode;
  points_per_ride: number;
  expiry_days: number;
  silver_threshold: number;
  gold_threshold: number;
  silver_bonus_percent: number;
  gold_bonus_percent: number;
  redeem_points: number;
  redeem_value: string;
  holders: number;
  open_points: number;
  redeemed_value: string;
}

// ------------------------------------------------------------ نقاطُ الهدايا ومتجرُ الهدايا (أمرُ المالك ١٦/١٢ السادس)

export type GiftAudience = "rider" | "captain" | "both";

/** **إعداداتُ الدولة** — المبالغُ نصوصٌ بخانات العملة كما يعيدها الخادم */
export interface GiftPointsSettingsIn {
  points_per_unit: number | null;
  fund_percent: string;
  rider_share_percent: number;
  launch_budget: string;
  rider_points_per_ride: number;
  captain_points_per_ride: number;
  referral_points: number;
  package_points: number;
  hold_days: number;
  daily_points_cap: number;
  same_pair_daily_cap: number;
  min_ride_km: string;
  monthly_referral_cap: number;
  monthly_card_cap: number;
  inactivity_months: number;
  warning_days: number;
  /** **نقاطُ فتح الحساب** — بعد أوّل رحلةٍ حقيقيّةٍ مدفوعة (أمرُ المالك ٢٠/١٢)؛ صفرٌ = مطفأة */
  welcome_points: number;
}

/** **ما كانت عليه الإعداداتُ قبل تعديل** — من قيد التدقيق، لمقارنة «حاسبة الهدايا» */
export interface GiftPointsSettingsHistory {
  changed_at: string;
  values: GiftPointsSettingsIn;
}

export interface GiftPointsSettings extends GiftPointsSettingsIn {
  country_code: CountryCode;
  currency: Currency;
  enabled: boolean;
}

/** **تقريرُ المكافآت** — كلُّه من الخلفية؛ لا حسابَ في اللوحة */
export interface GiftPointsReport {
  currency: Currency;
  revenue_last_month: string;
  fund_total: string;
  fund_rider: string;
  fund_captain: string;
  spent_rider: string;
  spent_captain: string;
  left_rider: string;
  left_captain: string;
  outstanding_points: number;
  earned_points_month: number;
  referrals_month: number;
  orders_month: number;
  points_cards_issued_value: string;
  points_cards_redeemed_value: string;
  points_cards_outstanding_value: string;
  /** **الالتزامُ المتبقّي من الكميّات المحدّدة** ورصيدُ الصندوق للمقارنة (٢٠/١٢) */
  committed_left_value: string;
  committed_left_items: number;
  fund_left_total: string;
}

export interface GiftCategoryIn {
  name: string;
  audience: GiftAudience;
  sort: number;
  is_hidden: boolean;
}

export interface GiftCategory extends GiftCategoryIn {
  id: string;
  slug: string | null;
}

export interface GiftProductIn {
  category_id: string;
  kind: "item" | "taxo_card" | "sub_card";
  name: string;
  description: string | null;
  images: string[];
  points: number;
  cost_value: string;
  monthly_quantity: number;
  audience: GiftAudience;
  min_captain_rating: string | null;
  status: "active" | "hidden" | "stopped";
  sort: number;
  denomination_id: string | null;
  /** **بطاقةُ اشتراك الكبتن** (`sub_card`، قرارُ المالك ١٧/١٢): خطّتُها — ونقاطُها سعرُ الخطّة × نسبةُ الدولة تحسبها الخلفيّة */
  plan_id?: string | null;
}

export interface GiftProduct extends GiftProductIn {
  id: string;
  used_this_month: number;
  /** ما بقي من الكميّة هذا الشهر — فارغٌ لهديّةٍ بلا كميّة */
  left_this_month: number | null;
  /** الحالُ كما يراها الراكبُ والكابتن (`available` · `sold_out` · `soon`) — فارغٌ لمن ليست له */
  state_rider: string | null;
  state_captain: string | null;
}

export interface GiftOrder {
  id: string;
  user_id: string;
  user_name: string;
  role: "rider" | "captain";
  product_name: string;
  product_kind: string;
  points: number;
  cost_value: string;
  status: "preparing" | "ready" | "collected" | "delivered" | "cancelled";
  created_at: string;
  status_changed_at: string | null;
  cancel_reason: string | null;
}

export interface GiftPointsAlert {
  id: string;
  user_id: string | null;
  kind: string;
  details: Record<string, unknown>;
  created_at: string;
  reviewed_at: string | null;
}

// ------------------------------------------------------------ الدفعُ بالبطاقة عبر Whop (٢٠٢٦-١١-١٣)

export interface WhopSwitch {
  key: string;
  title: string;
  hint: string;
  enabled: boolean;
}

export interface WhopMethod {
  /** «الكباتن» أو «الركّاب» */
  audience: string;
  method: AdminPayMethod;
}

/** **دفعةُ Whop** — النوعُ والجمهورُ والحالُ والمبلغُ ومرجعُ Whop وما قاله */
export interface WhopRequest extends AdminPaymentRequest {
  audience: string;
}

export interface WhopOverview {
  switches: WhopSwitch[];
  locked_countries: CountryCode[];
  keys_entered: boolean;
  contract_active: boolean;
  ready: boolean;
  sandbox: boolean;
  currency: string | null;
  webhook_url: string;
  methods: WhopMethod[];
  requests: WhopRequest[];
}

/** **ما يقوله Whop الآن عن دفعة** — محاولاتُها بحالها؛ قراءةٌ لا تكتب شيئاً */
export interface WhopLive {
  external_id: string;
  payments: { id?: string | null; status?: string | null; substatus?: string | null; total?: string | null }[];
}


// ------------------------------------------------------------------ بطاقاتُ الهدية (SPEC §١٠٠-أ/٣)

export type GiftDesign = "night" | "sunrise" | "city";
export type GiftChannel = "whatsapp" | "sms" | "email" | "copy";
export type GiftState = "created" | "sent" | "opened" | "scratched" | "redeemed" | "expired" | "cancelled" | "printed";

/** **الهديةُ بحالها وأوقاتها** — بلا رمزٍ ولا رابط. */
export interface GiftLink {
  id: string;
  card_id: string;
  serial: string;
  amount: string;
  currency: Currency;
  design: GiftDesign;
  recipient_name: string | null;
  message: string | null;
  state: GiftState;
  sent_channel: GiftChannel | null;
  created_at: string;
  sent_at: string | null;
  opened_at: string | null;
  open_count: number;
  scratched_at: string | null;
  redeemed_at: string | null;
  expires_at: string;
  cancelled_at: string | null;
  cancel_reason: string | null;
}

/** **الرابطُ أو الرمزُ هنا مرّةً واحدة.** */
export interface GiftCreated {
  gift: GiftLink | null;
  batch_id: string;
  serial: string;
  url: string | null;
  code: { serial: string; code: string } | null;
}


// ------------------------------------------------------------------ البائعون والبيعُ لحظةَ الطلب (SPEC §١٠٠-ب/٤–٥)

export interface PosSettings {
  pos_enabled: boolean;
  pos_daily_cap: number;
  pos_validity_days: number;
}

/** **خصمُ الكباتن %** (الترحيلة `0189`) — فارغٌ = بيعُ الكباتن مغلق ولو اشتعل مفتاحُه؛ يضبطه المالكُ وحدَه */
export interface CaptainDiscount {
  captain_discount_percent: string | null;
}

/** **سطرُ كبتنٍ في «المبيعات بحسب البائع»** — من الدفعات والدفتر في الخلفية */
export interface CaptainSellerReport {
  driver_id: string;
  name: string | null;
  phone: string | null;
  currency: Currency;
  batches: number;
  cards: number;
  redeemed: number;
  cancelled: number;
  unused: number;
  expired: number;
  face_amount: string;
  paid_amount: string;
}

export interface CardSeller {
  id: string;
  user_id: string;
  name: string;
  username: string | null;
  shop_id: string;
  shop_name: string;
  is_active: boolean;
  is_blocked: boolean;
  has_factor: boolean;
  must_change_password: boolean;
  created_at: string;
  currency: Currency;
  sold: number;
  redeemed: number;
  cancelled: number;
  sold_amount: string;
  redeemed_amount: string;
}

export interface ResellerMe {
  name: string;
  shop_name: string;
  country_code: CountryCode;
  currency: Currency;
  enabled: boolean;
  sold_today: number;
  daily_cap: number;
  validity_days: number;
  denominations: { id: string; amount: string; currency: Currency }[];
}

/** **الرمزُ هنا مرّةً واحدةً للإيصال** */
export interface ResellerSale {
  serial: string;
  code: string;
  amount: string;
  currency: Currency;
  shop_name: string;
  sold_at: string;
  expires_at: string;
}

export interface ResellerSaleRow {
  serial: string;
  amount: string;
  currency: Currency;
  state: TaxoCardState;
  sold_at: string;
  redeemed_at: string | null;
}


/** **سطرُ نوعٍ في تقرير البطاقات** (SPEC §١٠٠-ب/١٤) */
export interface CardKindReport {
  kind: "batch" | "gift" | "pos" | "captain" | "corporate";
  currency: Currency;
  batches: number;
  cards: number;
  redeemed: number;
  cancelled: number;
  unused: number;
  expired: number;
  redemption_rate: string;
  issued_amount: string;
  redeemed_amount: string;
  outstanding_amount: string;
  expired_amount: string;
}

/** **بياناتُ البائع في فواتير الشركات** (SPEC §١٠٠-ب/٧) — يكتبها المالكُ وحدَه؛ و«TAXO» حين تُترك فارغة */
export interface InvoiceSettings {
  invoice_seller_name: string | null;
  invoice_seller_tax_number: string | null;
}

/** **مراجعةُ الخريطة** (أمرُ المالك ١٨/١١ السابع) — `backend/app/schemas/map_community.py` */
export interface MapSuggestion {
  id: string;
  country_code: string;
  kind: "add" | "fix";
  name_ar: string;
  name_en: string | null;
  category: string;
  lat: number;
  lng: number;
  current_name: string | null;
  note: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  reviewed_at: string | null;
  review_note: string | null;
  map_place_id: string | null;
}

export interface RoadReportRow {
  id: string;
  kind: "works" | "closed" | "accident" | "jam";
  lat: number;
  lng: number;
  confirmations: number;
  expires_at: string;
  country_code: string;
  approved: boolean;
  status: "active" | "removed";
  created_at: string;
}

/** **الردودُ السريعة** (أمرُ المالك ٢٠/١١ الرابع، البند ٥٠) — `GET/PUT /admin/quick-replies/{country}`. */
export interface QuickReplySettings {
  country_code: CountryCode;
  driver_texts: string[];
  rider_texts: string[];
}

/** **اتّجاهُ سعر صرفٍ واحد** (التحويل بين الدول، ٢٠٢٦-١١-٢٢) — و`null` لما لم يُضبط بعد، لا صفر. */
export interface FxRate {
  from_currency: Currency;
  to_currency: Currency;
  rate: string | null;
  fee_percent: string | null;
  set_at: string | null;
  set_by_name: string | null;
}

/** حدّا التحويل بين الدول لدولة المرسل بعملتها — **وصفرٌ = لم يُضبط فيُردّ**. */
export interface CrossLimit {
  country_code: CountryCode;
  currency: Currency;
  daily_limit: string;
  monthly_limit: string;
}

// ------------------------------------------------------------ §١١٤ — نقاطُ الالتزام وحملةُ الإطلاق وعروضُ الركّاب

export interface CommitmentRule {
  country_code: CountryCode;
  is_enabled: boolean;
  window_start: string;
  window_end: string;
  span_minutes: number;
  max_break_minutes: number;
  max_total_break_minutes: number;
  points_per_day: number | null;
  points_per_credit_unit: number | null;
  credit_unit_value: string | null;
  daily_points_cap: number | null;
  monthly_points_cap: number | null;
  points_expiry_days: number | null;
  credit_expiry_days: number | null;
  require_service_area: boolean;
  max_accounts_per_device: number;
}

export interface CommitmentReportRow {
  driver_id: string;
  driver_name: string | null;
  met: number;
  disqualified: number;
  not_met: number;
  flagged: number;
  points_balance: number;
  credit_balance: string;
}

export interface DutyDayAdmin {
  id: string;
  driver_id: string;
  day: string;
  status: string;
  online_minutes: number;
  break_count: number;
  longest_break_minutes: number;
  total_break_minutes: number;
  span_start: string | null;
  span_end: string | null;
  reason: string | null;
  flags: string[];
  rides_completed: number;
}

export interface LaunchCampaignAdmin {
  enabled: boolean;
  show_banner: boolean;
  launch_date: string;
  launch_at: string;
  pre_launch_free_days: number;
  post_launch_free_days: number;
  zero_commission: boolean;
  banner: string;
  partner_notice: string;
  /** **نهايةُ الحملة بتاريخ** (البند ٢١، §١٣٤) — فارغةٌ ⇐ بالأيّام */
  ends_on?: string | null;
  days_left?: number | null;
  /** **ما صار يُحرَّر** (§١٤٨-أ) */
  name?: string;
  grants_from?: string | null;
  max_stacked?: number;
  texts?: Record<string, string>;
  countdown?: string;
  free_until?: string | null;
}

/** **حملةٌ من مُنشئ حملات الكباتن** (أمرُ المالك ٢٠٢٦-١٢-٠٨ السادس/ب، §١٤٨-ب) */
export type CaptainCampaignAudience = "approved_between" | "all_approved" | "founders" | "inactive" | "selected";
export type CaptainCampaignStatus = "draft" | "active" | "paused" | "ended";
export interface CaptainCampaign {
  id: string;
  name: string;
  country_code: CountryCode;
  city_ids: string[];
  vehicle_categories: string[];
  starts_on: string;
  ends_on: string;
  audience: CaptainCampaignAudience;
  approved_from: string | null;
  approved_to: string | null;
  inactive_days: number | null;
  selected_driver_ids: string[];
  free_days: number | null;
  free_until: string | null;
  commission_mode: "none" | "zero" | "reduced";
  commission_percent: string | null;
  delivery: "on_approval" | "at_start" | "manual";
  texts: Record<string, string>;
  status: CaptainCampaignStatus;
  tracking_code: string;
  copied_from: string | null;
  created_at: string;
  updated_at: string;
}
export interface CaptainCampaignPreview {
  eligible: number;
  already_granted: number;
  over_stack_limit: number;
  would_grant: number;
}
export interface CaptainCampaignResults {
  granted: number;
  by_source: Record<string, number>;
  active_now: number;
  tracking_code: string;
}

/** **التجربةُ الجافّة لمحاذاة نهاية الحملة** (البند ٢١) */
export interface LaunchAlignPlan {
  ends_on: string;
  target: string;
  approved_before_launch: number;
  to_extend: number;
  kept: number;
}

export interface LaunchGrantRow {
  driver_id: string;
  driver_name: string | null;
  kind: string;
  starts_at: string;
  ends_at: string;
  has_subscription: boolean;
}

export interface RiderPerks {
  country_code: CountryCode;
  free_cancel_seconds: number | null;
  premium_after_rides: number | null;
  premium_priority: boolean;
  /** **«الحدُّ الأدنى لأجرة الرحلة لتطبيق العروض»** (قرارُ المالك ١٨/١٢) — فارغٌ = بلا حدّ */
  offers_min_fare: string | null;
}

export interface PartnerCoupon {
  id: string;
  country_code: CountryCode;
  shop_name: string;
  shop_area: string | null;
  title: string;
  details: string | null;
  coupon_code: string | null;
  valid_from: string | null;
  valid_until: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface CaptainDiscounts {
  month: string;
  rides: { ride_id: string; completed_at: string | null; label: string; discount: string; fare: string | null; currency: string }[];
  total: string;
  count: number;
}

/** **المدنُ وقائمةُ المركبات** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢، SPEC §١٢٤). */
export interface AdminCity {
  id: string;
  country_code: CountryCode;
  governorate: string;
  name_ar: string;
  name_en: string | null;
  sort_order: number;
  active: boolean;
  /** كم كابتناً اختارها — عددٌ لا أسماء */
  drivers: number;
  /** **وكم راكباً** (أمرُ المالك ١٠/١٢ الثالث/أ/٢-د) — المدينةُ للإحصاء والحملات */
  riders?: number;
}
export interface AdminCitySummary {
  country_code: CountryCode;
  riders_with_city: number;
  riders_without_city: number;
  captains_with_city: number;
  captains_without_city: number;
}
export interface AdminVehicleModel {
  id: string;
  name_ar: string;
  name_en: string | null;
  /** `seed` · `captain` · `admin` */
  source: string;
  active: boolean;
}
export interface AdminVehicleMake extends AdminVehicleModel {
  models: AdminVehicleModel[];
}

/** **متطلّباتُ الوثائق لكلِّ دولةٍ وفئة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ٨، SPEC §١٢٥). */
export type RequirementMode = "required" | "optional" | "hidden";
export interface DocumentRequirements {
  doc_types: DocumentType[];
  defaults: DocumentType[];
  categories: { key: string; name: string }[];
  rows: { category: string; doc_type: DocumentType; mode: RequirementMode }[];
}

/** **«الجمهور»** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١١، SPEC §١٢٧) — مرآةُ `services/audience.AudienceFilter`. */
export interface AudienceFilter {
  role: "rider" | "driver";
  country_code?: CountryCode | null;
  city_ids?: string[];
  driver_status?: DriverStatus[];
  documents?: "incomplete" | "pending_review" | "complete" | null;
  blocked?: boolean | null;
  subscription?: "active" | "none" | null;
  vehicle_category?: string | null;
  signed_up_from?: string | null;
  signed_up_to?: string | null;
  active_within_days?: number | null;
  inactive_for_days?: number | null;
  app_version?: string | null;
  q?: string | null;
  include_test?: boolean;
}
export interface AudienceRow {
  user_id: string;
  name: string;
  country_code: CountryCode;
  created_at: string;
  last_seen_at: string | null;
  driver_status: DriverStatus | null;
  city_id: string | null;
  app_version: string | null;
}

/** **خريطةُ الكباتن والطلب** (البند ١٣، SPEC §١٢٩) — أعدادٌ مجمَّعةٌ في خلايا ومدن، لا موضعَ كبتنٍ ولا اسم. */
export interface CaptainMapCell {
  lat: number;
  lng: number;
  online: number;
  requests: number;
  unserved: number;
}
export interface CaptainMapCity {
  city_id: string | null;
  name: string;
  registered: number;
  approved: number;
  pending: number;
}
export interface CaptainMap {
  days: number;
  online_total: number;
  requests_total: number;
  cells: CaptainMapCell[];
  cities: CaptainMapCity[];
}

/** **منطقةٌ أو محافظة** في «خريطة الكباتن والطلب» (البند ١٨-ب) — أعدادٌ وحدَها */
export interface CaptainMapArea {
  governorate: string;
  city_id: string | null;
  name: string;
  registered: number;
  approved: number;
  /** أبلغ تطبيقُه عن نفسه خلال المدّة — لا عمودَ «آخرُ اتّصال» في النظام */
  active: number;
  online_now: number;
  trips: number;
  requests: number;
  unserved: number;
}

export interface CaptainMapAreas {
  days: number;
  governorates: CaptainMapArea[];
  areas: CaptainMapArea[];
}

/** **الاعتمادُ الآليُّ للوثائق** (البند ٨، SPEC §١٣٦) — `*` مفتاحُ الدولة، وما عداه مفتاحُ نوع */
export interface DocumentAutoRow {
  document_id: string;
  driver_id: string;
  driver_name: string | null;
  doc_type: DocumentType;
  review_status: DocumentReviewStatus;
  auto_reviewed_at: string;
}
export interface DocumentAutoRules {
  rules: Record<string, boolean>;
  doc_types: DocumentType[];
  recent: DocumentAutoRow[];
}

/** **جلسةُ موظّفٍ بجهازها** — `GET /admin/staff-devices` (تطبيقُ المشرف ٠٧/١٢، البند ٥) */
export interface StaffDevice {
  id: string;
  user_id: string;
  user_name: string;
  roles: string[];
  client_app: string | null;
  device_label: string | null;
  created_at: string;
  last_used_at: string;
  is_current: boolean;
}

/** **حزمةُ تطبيق المشرف** — `GET /admin/admin-app` (تطبيقُ المشرف ٠٧/١٢، البند ٤) */
export interface AdminAppInfo {
  available: boolean;
  version_name: string | null;
  version_code: number | null;
  size: number | null;
  sha256: string | null;
  published_at: string | null;
}

/** **هديةُ حملة الإطلاق** — `GET /admin/drivers/{id}/launch-gift` (الأمرُ الثاني/٢) */
export interface LaunchGift {
  status: "grantable" | "held" | "unavailable";
  current_end: string | null;
  new_end: string | null;
  undoable: boolean;
  /** **عمولتُها مجمَّدةٌ صفراً؟** — من الحملة في الخادم */
  zero_commission: boolean;
}

/** **قائمةُ السيّارات العامّة** (`GET /catalog/vehicles`) — ما يختار منه الكابتنُ في التسجيل. */
export interface CatalogMake {
  id: string;
  name_ar: string;
  name_en: string | null;
  models: { id: string; name_ar: string; name_en: string | null }[];
}

/** **نتيجةُ «تسجيل المركبة»** (SPEC §١٤٢-أ) — `remaining` ما بقي دون اعتماد الكابتن بأسمائه. */
export interface VehicleRegistrationResult {
  vehicle: Vehicle;
  created: boolean;
  changes: Record<string, { before: string | number | null; after: string | number }>;
  approved_documents: string[];
  driver_approved: boolean;
  remaining: string[];
}

/** **نتيجةُ تصحيح هويّة المركبة** (SPEC §١٤٢). */
export interface VehicleIdentityResult {
  vehicle: Vehicle;
  changes: Record<string, { before: string | number; after: string | number }>;
  saved: boolean;
  current_category: string;
  suggested_category: string | null;
  suggestion_reason: string;
  category_warning: boolean;
}

/** **«الكباتن المؤسِّسون»** (SPEC §١٤٤) */
export interface FounderRow {
  driver_id: string;
  number: number;
  name: string;
  country_code: CountryCode;
  city: string | null;
  founded_at: string;
  wall_opt_in: boolean;
  driver_status: string;
}
export interface FounderSettings {
  country_code: CountryCode;
  max_founders: number | null;
  ends_on: string;
  initial_done: boolean;
  taken: number;
  remaining: number | null;
  open: boolean;
  /** **مفتاحُ «كباتن المؤسِّسين»** (أمرُ المالك ١٠/١٢ الثالث/أ/٣) — مشغَّلٌ افتراضاً */
  enabled?: boolean;
  /** **هديّةُ سيارة المؤسِّس** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني) — `off` الافتراضيّ · `test` حساباتُ التجربة · `all` كلُّ المؤسِّسين */
  car_gift_mode?: FounderCarGiftMode;
}
export type FounderCarGiftMode = "off" | "test" | "all";

/** **تأثيراتُ الخريطة الاثنا عشر** — مرآةُ `MAP_EFFECTS` (`models/vehicle_skin.py`، ٠٢٣٤ + ٠٢٣٥) */
export type MapEffectKey =
  | "pulse" | "glow" | "trail" | "founder" | "ripple" | "orbit" | "halo" | "prism" | "sparkle" | "comet" | "crest" | "dawn"
  // المجموعةُ الثانية (أمرُ المالك ١٧/١٢ السابع، ٠٢٤٠)
  | "radar" | "beacon" | "brackets" | "aurora" | "neon" | "vortex" | "crown" | "meteor" | "spotlight" | "starburst" | "laurel" | "fireworks";

/** ── هدايا التأثيرات والسيارات (أمرُ المالك ١٧/١٢ «ثالثاً»، ٠٢٤١) — مرآةُ `schemas/cosmetic_gift.py` ── */
export type CosmeticGiftAudienceKind = "driver" | "founders" | "country" | "city" | "top";
export type CosmeticGiftAudience = {
  audience: CosmeticGiftAudienceKind;
  country_code?: CountryCode | null;
  city_id?: string | null;
  driver_id?: string | null;
  phone?: string | null;
  top_n?: number | null;
};
export type CosmeticGiftIn = CosmeticGiftAudience & {
  skin_id: string;
  message?: string | null;
  /** `null` دائمة — وإلّا أيّامٌ من الاستلام */
  duration_days?: number | null;
};
/** كم كابتناً تصله قبل الضغط — ولكابتنٍ واحدٍ اسمُه الأوّل */
export type CosmeticGiftPreview = { count: number; name: string | null; already_owned: number };
export type CosmeticGift = {
  id: string;
  skin_id: string;
  skin_name: string;
  skin_kind: "car" | "effect";
  audience: CosmeticGiftAudienceKind;
  country_code: CountryCode | null;
  city_id: string | null;
  target_driver_id: string | null;
  top_n: number | null;
  message: string | null;
  duration_days: number | null;
  recipients_count: number;
  claimed_count: number;
  granted_by_name: string | null;
  created_at: string;
};
export type CosmeticGiftList = { total: number; items: CosmeticGift[] };

/** صورةُ منتجٍ في متجر الهدايا بعد الضغط (أمرُ المالك ١٧/١٢ «رابعاً») */
export type GiftProductImage = { id: string; url: string; width: number; height: number; bytes: number };
export interface FounderCandidate {
  driver_id: string;
  name: string;
  city: string | null;
}
export interface FounderAmbassadorRow {
  week_start: string;
  driver_id: string;
  number: number;
  name: string;
  approved_referrals: number;
}

/** **«التسعير الإضافيّ وجداول المدن»** (SPEC §١٤٥) */
export interface SurchargeRule {
  night_enabled: boolean;
  night_start: string | null;
  night_end: string | null;
  night_percent: string | null;
  peak_enabled: boolean;
  peak_levels: { ratio?: string; percent?: string }[] | null;
  peak_hours: { from?: string; to?: string; percent?: string; days?: number[] | null }[] | null;
  peak_cap_percent: string | null;
  peak_step_percent: string | null;
  weather_enabled: boolean;
  weather_auto: boolean;
  weather_manual: boolean;
  weather_rain_mm: string | null;
  weather_wind_kmh: string | null;
  weather_temp_high: string | null;
  weather_temp_low: string | null;
  weather_percent: string | null;
  weather_cap_percent: string | null;
  combine_mode: string;
  combined_cap_percent: string | null;
}
export interface CitySurcharge {
  city_id: string;
  name_ar: string;
  center_lat: string | null;
  center_lng: string | null;
  radius_km: string | null;
  rule: SurchargeRule | null;
  prices: { vehicle_category: string; base_fare: string; price_per_km: string; price_per_min: string; minimum_fare: string; enabled: boolean }[];
  live: { night: string | null; peak: string | null; weather: string | null };
}
export interface Surcharges {
  country_code: CountryCode;
  country: SurchargeRule | null;
  cities: CitySurcharge[];
  events: { city_id: string; kind: string; peak_percent: string; started_at: string; ended_at: string | null }[];
}
export interface CountrySurchargeIn {
  night_enabled: boolean;
  night_start: string | null;
  night_end: string | null;
  night_percent: string | null;
  peak_enabled: boolean;
  weather_enabled: boolean;
  combine_mode: string;
  combined_cap_percent: string | null;
}
export interface CitySurchargeIn {
  night_enabled: boolean;
  night_start: string | null;
  night_end: string | null;
  night_percent: string | null;
  peak_enabled: boolean;
  peak_levels: { ratio: string; percent: string }[] | null;
  peak_hours: { from: string; to: string; percent: string }[] | null;
  peak_cap_percent: string | null;
  peak_step_percent: string | null;
  weather_enabled: boolean;
  weather_auto: boolean;
  weather_rain_mm: string | null;
  weather_wind_kmh: string | null;
  weather_temp_high: string | null;
  weather_temp_low: string | null;
  weather_percent: string | null;
  weather_cap_percent: string | null;
}
export interface SurchargePreviewIn {
  country_code: CountryCode;
  city_id: string | null;
  vehicle_category: string;
  distance_km: string;
  duration_min: string;
  night_percent: string | null;
  peak_percent: string | null;
  weather_percent: string | null;
}
export interface SurchargePreview {
  lines: { kind: string; amount: string }[];
  fare: string;
  rounded_fare: string;
  applied: Record<string, string>;
  commission_percent: string;
  captain_net: string;
  city_table: boolean;
}

/** **«حصّالة الكابتن»** (SPEC §١٤٦) — إعدادُ الدولة، **للمالك وحدَه** */
export interface SavingsSettings {
  country_code: CountryCode;
  enabled: boolean;
  max_per_captain: string | null;
  max_per_goal: string | null;
  max_goals: number | null;
  suggest_enabled: boolean;
  suggest_amount: string | null;
  suggest_every: number | null;
}
export interface SavingsSettingsIn {
  enabled: boolean;
  max_per_captain: string | null;
  max_per_goal: string | null;
  max_goals: number | null;
  suggest_enabled: boolean;
  suggest_amount: string | null;
  suggest_every: number | null;
}
export interface SavingsTotalRow {
  driver_id: string;
  country_code: CountryCode;
  frozen: string;
  goals: number;
}
export interface SavingsTotals {
  total: string;
  captains: number;
  rows: SavingsTotalRow[];
}

/** **«بطاقات المؤسس»** (§١٤٩) — مرآةُ `FounderCardOut`: ما ترسمه القوالبُ لكابتنٍ واحد */
export interface FounderCard {
  founder: boolean;
  name: string;
  number: number | null;
  country_code: CountryCode;
  founded_at: string | null;
  year: number | null;
  certificate_code: string | null;
  has_photo: boolean;
  has_signature: boolean;
}
/** **«توقيع المالك»** — مرآةُ `SignatureOut` */
export interface OwnerSignature {
  has_signature: boolean;
  updated_at?: string | null;
}

// ── أزرارُ الشريط العائم لكلِّ تطبيقٍ ودولة (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧) — `backend/app/routers/admin_nav_bars.py`
export type NavBarApp = "rider" | "captain" | "supervisor";

export interface NavDestination {
  key: string;
  label: string;
  icon: string;
  to: string;
  /** الرئيسيّةُ (و«القائمة» في تطبيق المشرف) — لا تُحذف */
  required: boolean;
}

export interface NavBarAppRow {
  app: NavBarApp;
  items: string[];
  is_default: boolean;
  updated_at: string | null;
  updated_by: string | null;
  defaults: string[];
  destinations: NavDestination[];
}

export interface NavBarChange {
  at: string;
  by: string | null;
  app: NavBarApp | null;
  before: string[];
  after: string[];
}

export interface NavBars {
  country_code: CountryCode;
  min_items: number;
  max_items: number;
  apps: NavBarAppRow[];
  history: NavBarChange[];
}

/** **وضعُ الثلج في الافتتاحيّة** (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً) — `GET/PUT /admin/seasonal/snow`؛ والتاريخان `YYYY-MM-DD` أو `null` */
export interface SnowSettingState {
  enabled?: boolean;
  starts_on?: string | null;
  ends_on?: string | null;
}

export interface SnowSettingChange {
  at: string;
  by: string | null;
  before: SnowSettingState;
  after: SnowSettingState;
}

export interface SnowSetting {
  enabled: boolean;
  starts_on: string | null;
  ends_on: string | null;
  updated_at: string | null;
  history: SnowSettingChange[];
}

/** **المظهرُ الموسميّ في `/config`** (٢٠٢٦-١٢-١٠) — مرآةُ `SeasonalOut` في الخلفية؛ واجهةٌ مسمّاةٌ لا كائنٌ في السطر: `check:config` يقرأ كلَّ
 *  `اسم?: { … }` بعد `providers:` مزوّداً */
export interface SeasonalConfig {
  snow?: import("@/taxo2/splash/snow").SnowState;
}

// ------------------------------------------------------------ «تابعنا» — حساباتُ TAXO الرسميّة لكلِّ دولة (SPEC §١٦٣، ١١/١٢)

/** المنصّاتُ الخمس — `Literal` في الخلفيّة (`routers/social_links.Network`) لا تعداد؛ **ولا واتساب** */
export type SocialNetwork = "facebook" | "instagram" | "tiktok" | "x" | "youtube";

export interface SocialLink {
  id: string;
  country_code: CountryCode;
  network: SocialNetwork;
  label: string;
  url: string;
  show_rider: boolean;
  show_captain: boolean;
  show_site: boolean;
  hidden: boolean;
  position: number;
  updated_at: string | null;
}

export interface SocialLinkLogEntry {
  at: string;
  actor: string | null;
  action: string;
  details: Record<string, unknown>;
}

// ===================================================================== لوحةُ العروض (أمرُ المالك ٢٠٢٦-١٢-١٢ الثالث وقرارُه)

export type OfferStatus = "off" | "scheduled" | "ended" | "waiting" | "active";
export type OfferBearer = "free_captains" | "captain" | "company";
export type WomenServiceState = "off" | "soon" | "on";

export interface BoardOfferStats {
  uses: number;
  riders: number;
  captain_carried: string;
  company_carried: string;
  company_budget_used: string;
  grants: number;
  days: number;
  interests: number;
}

export interface BoardOffer {
  id: string;
  country_code: CountryCode;
  key: string;
  audience: "riders" | "captains";
  is_enabled: boolean;
  status: OfferStatus;
  status_label: string;
  starts_at: string | null;
  ends_at: string | null;
  title: string;
  subtitle: string | null;
  rules: string | null;
  value_type: "percent" | "fixed" | "days" | "badge";
  value: string | null;
  max_discount: string | null;
  per_user_limit: number | null;
  total_usage_limit: number | null;
  days_mask: number | null;
  minute_from: number | null;
  minute_to: number | null;
  city: string | null;
  bearer_mode: OfferBearer;
  company_budget: string | null;
  params: Record<string, unknown>;
  is_discount: boolean;
  needs_women: WomenServiceState | null;
  code: string | null;
  updated_at: string | null;
  stats: BoardOfferStats;
}

export interface OffersBoard {
  country_code: CountryCode;
  women_state: WomenServiceState;
  offers: BoardOffer[];
}

export interface OfferLogRow {
  at: string;
  actor: string | null;
  changes: Record<string, { old: unknown; new: unknown }>;
}

/** **«عرض الراكب الجديد»** (أمرُ المالك ٢٣/١٢، `/admin/first-ride`) — قيمُه كلُّها، وحدُّ السحب والمحجوزُ من إعداد المحفظة نفسِه. */
export interface FirstRideValues {
  enabled: boolean;
  max_amount: string;
  rides_per_rider: number;
  rides_per_captain: number;
  captain_total: string;
  min_ride_km: string;
  busy_message: string;
  starts_at: string | null;
  ends_at: string | null;
  min_withdrawal_amount: string;
  withdrawal_reserve_amount: string;
}

export interface FirstRideChange {
  field: string;
  before: string | number | boolean | null;
  after: string | number | boolean | null;
}

export interface FirstRidePreview {
  changes: FirstRideChange[];
  effect: {
    country_code: CountryCode;
    captains_total: number;
    captains_open_before: number;
    captains_open_after: number;
    highest_before_total: string;
    highest_after_total: string;
    spent_total: string;
  };
}

export interface FirstRidePeriod {
  label: string;
  rides: number;
  cost_amount: string;
}

export interface FirstRidePage {
  country_code: CountryCode;
  currency: Currency;
  values: FirstRideValues;
  open_now: boolean;
  captains_total: number;
  captains_open: number;
  highest_total: string;
  today: FirstRidePeriod;
  month: FirstRidePeriod;
  total: FirstRidePeriod;
  days: FirstRidePeriod[];
  months: FirstRidePeriod[];
  cities: FirstRidePeriod[];
  captains: {
    driver_id: string;
    name: string;
    city: string | null;
    rides: number;
    received_amount: string;
    rides_left: number;
    left_amount: string;
  }[];
  log: { id: string; at: string; actor: string | null; changes: FirstRideChange[]; undo_of: string | null }[];
}

export interface CaptainInvitesRow {
  driver_id: string;
  name: string;
  invited: number;
  qualified: number;
  days: number;
}

// ------------------------------------------------------------ الدفعُ بكليك في الأردن (أمرُ المالك ١٨/١٢)

/** **دفعةُ كليك في الطابور** — ومن صاحبها اسمُه الأوّلُ وهاتفٌ مقنَّعٌ لا غير. */
export interface CliqPayment {
  id: string;
  public_ref: string;
  currency: Currency;
  purpose: PaymentRequestPurpose;
  /** «شحن محفظة» · «اشتراك» · «باقة كيلومترات» — بكلمات المراجع */
  purpose_label: string;
  owner_type: "rider" | "driver";
  amount: string;
  credited_amount: string | null;
  status: PaymentRequestStatus;
  reference: string | null;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  rejection_reason: string | null;
  outcome_note: string | null;
  invoice_number: string | null;
  has_receipt: boolean;
  receipt_content_type: string | null;
  first_name: string;
  masked_phone: string;
  /** **دفعتي أنا** — فلا يُرسم زرُّ اعتمادٍ سيُردّ */
  mine: boolean;
}

/** **بطاقةُ المالك** — المعرّفُ واسمُ المستلم يكتبهما المالكُ بنفسه. */
export interface CliqSettings {
  exists: boolean;
  configured: boolean;
  enabled: boolean;
  alias: string | null;
  recipient: string | null;
  min_amount: string | null;
  max_amount: string | null;
  currency: Currency;
}

// ------------------------------------------------------------ المالُ في الرئيسيّة (إضافةُ المالك ١٨/١٢)

export interface FinanceTally {
  count: number;
  total: string;
}

export interface FinanceCountryBoard {
  country_code: CountryCode;
  currency: Currency;
  pending_payments: FinanceTally;
  pending_cliq: number;
  pending_withdrawals: FinanceTally;
  pending_subscriptions: FinanceTally;
  approved_today: FinanceTally;
}

/** **صاحبُ المعاملة كاملاً** (أمرُ المالك ١٩/١٢) — لصفحة «المالية» وحدَها؛ والإشعاراتُ وبطاقةُ الرئيسيّة بالاسم المختصر */
export interface FinancePerson {
  full_name: string;
  phone: string;
  /** rider · captain */
  role: "rider" | "captain" | string;
  /** حسابُ تجربة — لا يصل إلا بفلتر «إظهار التجربة» للمالك */
  test: boolean;
  /** **صورتُه في البطاقة** (ملاحظةُ المالك ١٩/١٢): الكابتنُ بوثيقة صورته، والراكبُ بصورة ملفّه — وبلا صورةٍ الحروفُ الأولى */
  user_id?: string | null;
  has_photo?: boolean;
  driver_id?: string | null;
  photo_document_id?: string | null;
}

export interface FinanceApproved {
  id: string;
  country_code: CountryCode;
  currency: Currency;
  amount: string;
  method: string;
  purpose: string;
  name: string;
  at: string;
  /** approved · rejected */
  status?: string;
  role?: string;
  test?: boolean;
  /** في صفحة «المالية» وحدَها — `null` في بطاقة الرئيسيّة */
  person?: FinancePerson | null;
  plan?: string | null;
  discount_name?: string | null;
  discount_amount?: string | null;
  reason?: string | null;
}

export interface FinanceHome {
  pending_total: number;
  countries: FinanceCountryBoard[];
  recent: FinanceApproved[];
}

/** **ملخّصُ صفحة «المالية»** (أمرُ المالك ١٨/١٢ الثاني) — قراءةٌ وحدَها */
export interface FinanceCountrySums {
  country_code: CountryCode;
  currency: Currency;
  today: FinanceTally;
  week: FinanceTally;
}

export interface FinanceWithdrawalLine {
  id: string;
  country_code: CountryCode;
  currency: Currency;
  amount: string;
  /** pending · approved · paid · rejected */
  status: string;
  name: string;
  at: string;
  person: FinancePerson;
  /** cliq · bank · ccp · baridimob · cash */
  method: string;
}

export interface FinanceSubscriptionLine {
  id: string;
  country_code: CountryCode;
  currency: Currency;
  amount: string;
  plan: string;
  method: string;
  /** active · expired · cancelled */
  status: string;
  name: string;
  at: string;
  person: FinancePerson;
  list_price?: string | null;
  discount_name?: string | null;
  discount_amount?: string | null;
}

export interface FinancePageSummary {
  countries: FinanceCountrySums[];
  approved: FinanceApproved[];
  rejected: FinanceApproved[];
  withdrawals: FinanceWithdrawalLine[];
  subscriptions: FinanceSubscriptionLine[];
  includes_test?: boolean;
}

/** **طلبٌ ماليٌّ معلّق** — `type`: cliq · transfer · payment_request · withdrawal · topup_request · claim */
export interface FinanceWaiting {
  type: string;
  id: string;
  country_code: CountryCode;
  currency: Currency;
  amount: string;
  label: string;
  name: string;
  at: string;
  person: FinancePerson;
  plan?: string | null;
  method?: string;
}

/** **«أرسل لهذا الكابتن»** (أمرُ المالك ٣١/١٢/٢٠٢٦ الثاني) — حالُ الإرسال كما يقولها الخادم */
export type CaptainSendState = "waiting_rider" | "sent" | "notified" | "on_screen" | "accepted" | "declined" | "expired" | "unfit" | "ended";

export interface CaptainSendRow {
  id: string;
  driver_id: string;
  driver_name: string;
  state: CaptainSendState;
  reason: string | null;
  /** وصلت شاشةَ هاتفه فعلاً */
  reached: boolean;
  online: boolean;
  sent_at: string;
  sent_by: string | null;
}

export interface WaitingSpot {
  lat: number;
  lng: number;
  address: string | null;
}

export interface WaitingRide {
  id: string;
  country_code: CountryCode;
  rider_id: string;
  rider_name: string;
  rider_phone: string | null;
  pickup: WaitingSpot;
  dropoff: WaitingSpot;
  vehicle_category: string;
  fare: string;
  currency: Currency;
  gendered: boolean;
  /** `searching` يدور الآن · `ended` انتهى بحثُه للتوّ · `taken` قَبِله من أرسله المشرف */
  state: "searching" | "ended" | "taken";
  created_at: string;
  waiting_seconds: number;
  seconds_left: number;
  offered: number;
  refused: number;
  sends: CaptainSendRow[];
  /** تصله إشعاراتُ TAXO — وإلا يُتّصل به */
  rider_reachable: boolean;
}

export interface CaptainCandidate {
  driver_id: string;
  name: string;
  phone: string | null;
  online: boolean;
  distance_km: number | null;
  minutes: number | null;
  lat: number | null;
  lng: number | null;
  vehicle: string | null;
  plate: string | null;
  category: string | null;
  /** `null` يصلح — وإلا السببُ كما يُقرأ، **ومعه حلُّه بضغطة** */
  reason: string | null;
  way: "call_captain" | "open_captain" | "call_rider" | "resend" | null;
  missed: boolean;
  /** أبعدُ من نطاق الدولة — يُسأل الراكبُ عن بُعده قبل أن تثبت الرحلة */
  outside: boolean;
  /** تطبيقُ الراكب لا يسأله — يتّصل به المشرفُ ويؤكّد عنه */
  ask_by_phone: boolean;
}

// ------------------------------------------------- التحديثُ المباشرُ للتطبيقين — `routers/admin_app_updates.py`

export type AppUpdateState = "live" | "stopped" | "reverted";

export interface AppUpdateRow {
  id: string;
  app: "rider" | "captain";
  runtime: string;
  bundle: number;
  commit: string;
  notes: string;
  size_bytes: number;
  state: AppUpdateState;
  published_at: string;
  state_at: string | null;
  /** أحدثُ ما في حزمته — وعليه وحدَه يعمل الإيقافُ والرجوع */
  newest: boolean;
  on_it: number;
  of: number;
  by_country: Partial<Record<CountryCode, number>>;
}

export interface AppUpdatePerson {
  user_id: string;
  name: string;
  country_code: CountryCode;
  build: number;
  seen_at: string;
}

// ------------------------------------------------- «ادعُ 100 صديق» — `routers/invite_goals.py`

/** مئةُ صديق · عشرون صديقاً — عرضان بمفتاحين */
export type InviteOffer = "big" | "small";

export interface InviteGoalSettings {
  country_code: CountryCode;
  offer: InviteOffer;
  enabled: boolean;
  friends: number;
  percent: string;
  max_amount: string;
  rides: number;
  valid_days: number;
  started_at: string | null;
}

export interface InviteGoalReview {
  id: string;
  user_id: string;
  name: string;
  counted: number;
  unconfirmed: number;
  same_phone: number;
  old_phone: number;
  rode: number;
  busiest_hour: number;
  /** ما يستحقّ نظرةً ثانية — يحكم به الخادم */
  look_twice: boolean;
  reached_at: string;
}

export interface InviteGoalPage {
  settings: InviteGoalSettings;
  currency: Currency;
  stats: { started: number; completed: number; new_riders: number; cost: string };
  waiting: InviteGoalReview[];
}

export type InviteGoalUpdate = Partial<Pick<InviteGoalSettings, "enabled" | "friends" | "percent" | "max_amount" | "rides" | "valid_days">>;

/** صفٌّ من «لماذا رفض الكباتن» — يومٌ ومدينة (SPEC §١٩٣) */
export interface OffersWhyRow {
  day: string;
  city: string | null;
  offered: number;
  accepted: number;
  declined: number;
  cancelled: number;
  expired: number;
  unseen: number;
  rang: number;
  silent: number;
  heard: number;
  unheard: number;
  reasons: Record<string, number>;
}

export interface OffersWhy {
  country_code: string;
  rows: OffersWhyRow[];
}

/** المؤسسون · معتمدون غير مؤسسين · اعتُمدوا بعد الحملة · ينتهي مجّانيُّهم خلال ٧ أيّام · انتهى اشتراكهم (SPEC §١٩٥) */
export type CaptainPreset = "founders" | "not_founders" | "after_campaign" | "free_ending" | "expired";

/** على من تقع العمليّة — المحدَّدون، أو `all_matching` بمرشّحات القائمة */
export interface CaptainSelection {
  country_code: CountryCode;
  kind: "free_days" | "founder_add" | "founder_remove";
  driver_ids?: string[];
  all_matching?: boolean;
  filter?: DriverListFilter;
  mode?: "days" | "until";
  days?: number;
  until?: string;
}

export interface OperationNotice {
  notify?: boolean;
  notice_title?: string;
  notice_body?: string;
}

export interface CaptainOperationLine {
  driver_id: string;
  name: string;
  until_before: string | null;
  until_after: string | null;
  number_before: number | null;
  number_after: number | null;
}

/** **الملخّصُ قبل التأكيد** — من الخادم، بلا كتابة */
export interface CaptainOperationPlan {
  title: string;
  count: number;
  lines: CaptainOperationLine[];
  unchanged: CaptainOperationLine[];
  excluded: { name: string; reason: string }[];
  notes: string[];
}

export interface CaptainOperation {
  id: string;
  kind: string;
  title: string;
  count: number;
  notified: number;
  actor_name: string;
  created_at: string;
  undone_at: string | null;
  fresh: boolean;
}

/** «لمن التمديد؟» — اختيارُ الشاشة (`captain_operations.AUDIENCES`) */
export type ExtendFor = "beneficiaries" | "joiners" | "both";

export interface CampaignStep {
  country_code: CountryCode;
  campaign: string;
  action: "extend" | "renew" | "stop";
  until?: string;
  audience?: ExtendFor;
}

export interface CampaignCard {
  key: string;
  name: string;
  country_code: CountryCode;
  status: "active" | "ended" | "stopped" | "off" | "draft";
  starts_on: string | null;
  ends_on: string | null;
  beneficiaries: number;
  terms: string;
}

// ------------------------------------------------- مكافأةُ الوصول — `routers/admin_arrival_bonus.py` (SPEC §١٩٧)

export interface ArrivalBonusUpdate {
  per_km: string;
  free_km: string;
  max_per_ride: string;
  daily_cap: string;
  days: number;
}

export interface ArrivalBonusRow {
  ride_id: string;
  captain_name: string;
  km: string;
  amount: string;
  /** `promised` رحلتُها جارية · `paid` دُفعت · `void` لم تكتمل فعادت إلى السقف */
  state: "promised" | "paid" | "void";
  at: string;
}

export interface ArrivalBonus extends ArrivalBonusUpdate {
  country_code: CountryCode;
  currency: Currency;
  enabled: boolean;
  /** مشغّلةٌ ولم تنتهِ مدّتُها */
  running: boolean;
  started_at: string | null;
  ends_at: string | null;
  spent_today: string;
  left_today: string;
  total_paid: string;
  rides_paid: number;
  pending: string;
  may_change: boolean;
  rows: ArrivalBonusRow[];
}
