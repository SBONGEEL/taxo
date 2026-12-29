/** أنواع ما تعيده الخلفية — مرآةٌ لـ `backend/app/schemas`.
 *
 * تُكتب بيدٍ ولا تُولَّد: التوليد من OpenAPI يجرّ أداةً وخطوةَ بناءٍ لواجهةٍ
 * تقرأ عشرين مساراً. وما يهم هنا أن يكون كل حقلٍ **بنفس اسمه ونوعه** في
 * الطرفين — فالمبالغ نصوصٌ لا أرقام (`NUMERIC(12,3)` يصل JSON نصّاً، وتحويله
 * إلى `number` يفتح باب الفاصلة العائمة على مالٍ حقيقي).
 */

// **شكلُ الفُتات يسكن حيث يُبنى** (`lib/breadcrumbs.ts`) لا هنا — وهذا الملفُّ
// مرآةُ الخلفية، والفُتاتُ الشيءُ الوحيدُ في الحمولة **يصنعه العميل**.
// و`import type` يُمحى عند التصريف، **فلا مستوردَ في وقت التشغيل ولا دورة**.
import type { Crumb } from "@/lib/breadcrumbs";
import type { FxKey } from "@/taxo2/Fx";

export type CountryCode = "JO" | "LY" | "DZ";
/** **حالُ السوق** (SPEC §٧٤-أ/٢) — مرآةُ `MarketStatus` في الخلفية (`check:enums`). */
export type MarketStatus = "open" | "closed";

/** **سوقٌ من أسواق حساب التجربة** (SPEC §٧٤-أ/١٠) — `GET /auth/test-markets`، **وفارغةٌ لغير حساب التجربة**. */
export interface TestMarket {
  country_code: CountryCode;
  name: string;
  status: MarketStatus;
  current: boolean;
}
/** **ما يراه التسجيلُ من الدولة** — مرآةُ `SignupState`: `open` تُختار · `soon` «قريباً» · `stopped` «متوقفة» · `hidden` لا تُرسم. */
export type SignupState = "open" | "soon" | "hidden" | "stopped" | "visible";
export type Currency = "JOD" | "LYD" | "DZD";
/** **مفتاحُ فئة الرحلة** (SPEC §٦٧) — `economy` · `comfort` **أو فئةٌ أضافها المشرف**: الفئةُ صارت بياناً في الخلفية، فالمفتاحُ نصّ. */
export type VehicleCategory = string;
export type UserRole = "rider" | "driver" | "admin" | "support" | "owner" | "payment_reviewer" | "card_seller";

export type RideStatus =
  | "requested"
  | "searching"
  | "accepted"
  | "arrived"
  | "in_progress"
  /** وقوفٌ عند محطةٍ وسيطة (المرحلة 12-ب) — حالةٌ **داخل** الرحلة. */
  | "at_stop"
  | "completed"
  | "cancelled_by_rider"
  | "cancelled_by_driver"
  | "no_driver_found";

/** ومنها `promo` (12-ز): **قناةٌ لا يدفعها الراكب** — تُنشئها المنصةُ بقيمة
 *  خصم الكوبون فتظهر صفَّاً في الإيصال. لا تُعرض خياراً في شاشة الدفع. */
export type PaymentMethod =
  "cash" | "cliq" | "card" | "wallet" | "promo" | "share" | "commute"
  // **رصيدُ الاشتراك من نقاط الالتزام** (SPEC §١١٤-ب)
  | "subscription_credit";
/** و`voided` (§٦٤-ز): **دفعةٌ بدّل الراكبُ طريقتَها** قبل أن يُقِرّ أو يؤكّد الكبتن — صفٌّ باقٍ لا يشغل مبلغاً
 *  (`design/PAYMENTS-UNCONFIRMED.md` §٢-١)، **وليس «فاشلة»**: تلك حكمٌ على مالٍ لم يصل. */
export type PaymentStatus =
  "pending" | "confirmed" | "failed" | "disputed" | "refunded" | "voided";

export type VerificationMethod =
  | "firebase"
  | "sms_otp"
  | "whatsapp_otp"
  // **مرآةُ التعداد لا قناةَ إثباتِ رقم**: البريدُ يُثبت البريد، **ولا يصل
  // هذا الاتحادَ من `verification` ولا من `verification_channels`** — تلك
  // تجيب «ما الذي يُثبت ملكيةَ هذا الرقم؟». وبابُه `email_signup` وحدَه.
  | "email_otp"
  | "none";

/** القنواتُ التي نرسل فيها رمزاً نحن — وما بينها مخرجُ ارتدادٍ (12-هـ). */
export type OtpChannel = "whatsapp_otp" | "sms_otp";

export interface AuthMethod {
  login: "password";
  verification: VerificationMethod;
  otp_length: number | null;
  /** **أيُعرض بابُ «سجّل ببريدك» في هذا السوق؟** — العقدُ والمفتاحُ معاً.
   *
   *  **وليس عضواً في `verification_channels`**: تلك تُثبت **ملكيةَ الرقم**،
   *  والبريدُ يُثبت البريد — وخلطُهما يفتح حساباً كاملَ الصلاحية برقمٍ لم
   *  يملكه أحد. */
  email_signup: boolean;
  /** القنواتُ المهيأة بترتيب الأولوية — أوّلُها هو `verification` (12-هـ). */
  channels?: string[];
}

/** تفضيلُ جنس الطرف الآخر — مرآةُ `GenderPreference` في الخلفية. */
export type GenderPreference = "male" | "female" | "any";

/** **من يدفع أجرةَ رحلةٍ لشخصٍ آخر أو طرد** (§٦٣-ج/١ و/٤) — مرآةُ `RidePayer` في الخلفية بأعضائها الثلاثة.
 *
 *  `requester` صاحبُ الحساب (كلُّ رحلةٍ عاديّة)، **وفي رحلةٍ لغيره يدفع بالمحفظة أو البطاقة وحدهما**؛ و`passenger_cash`
 *  الراكبُ الفعليُّ نقداً، **ودفعتُه تفتحها الخلفيةُ عند الإنهاء** — فلا قناةَ يختارها صاحبُ الحساب أصلاً. **و`recipient_cash`
 *  مستلمُ الطرد نقداً عند التسليم** — ودفعتُه يفتحها الإنهاءُ كذلك. */
export type RidePayer = "requester" | "passenger_cash" | "recipient_cash";

/** **الراكبُ الفعليُّ ومن يدفع** كما يُرسل مع الطلب (`RideForOtherIn`) — **والرقمُ يُطبَّع في الخلفية** إلى E.164
 *  بقواعد السوقين، ورقمٌ لا يُطبَّع يرفض الطلبَ كلَّه برسالتها. */
export interface RideForOther {
  name: string;
  phone: string;
  payer: RidePayer;
}

/** **الطرد** كما يُرسل مع الطلب (`ParcelIn`، §٦٣-ج/٤) — المستلمُ ومن يدفع **وإقرارُ المرسل بالشروط**: طلبٌ بلا إقرارٍ ترفضه
 *  الخلفية، وبفئةٍ غيرِ الاقتصادي كذلك. **والرقمُ يُطبَّع هناك** بقواعد السوقين كرقم الراكب الفعليّ. والدافعُ المرسلُ (بأيِّ
 *  قناةٍ — هو عند الالتقاط) **أو المستلمُ نقداً**؛ ولا `passenger_cash` في طرد. */
export interface RideParcel {
  recipient_name: string;
  recipient_phone: string;
  recipient_address: string;
  payer: Exclude<RidePayer, "passenger_cash">;
  accepted_terms: boolean;
  /** **«أحضر غرضي»** (§٧٢-ج/١) — الحقولُ الثلاثةُ حينها **لمن يسلّم الغرضَ للكبتن** وعنوانِ الاستلام، و`item` وصفُ الغرض؛
   *  والدافعُ `requester` وحدَه. وغيابُهما طردٌ كما كان. */
  fetch?: boolean;
  item?: string;
}

/** **من أين يُدفع محجوزُ الساعات عند البدء** (§٦٣-ج/٥) — `wallet` دفعةٌ تُسوّى لحظةَ يبدأ الكبتن (ورصيدٌ لا يكفي يرفض البدءَ
 *  برسالته)، و`cash` دفعةٌ نقديّةٌ معلَّقةٌ يؤكّد الكبتنُ استلامَها. **وما زاد يُدفع في النهاية** بالمسار القائم. */
export type HourlyPrepay = "wallet" | "cash";

/** **بالساعة** كما تُرسل مع الطلب (`HourlyIn`) — الساعاتُ (من ١ إلى سقف السوق) ومن أين يُدفع محجوزُها. **والخلفيةُ هي الحارس**:
 *  مفتاحٌ مطفأٌ أو سعرٌ صفرٌ ⇒ `hourly_unavailable`، وغيرُ الاقتصادي أو ساعاتٌ خارج السقف ⇒ `invalid_input`. */
export interface RideHourly {
  hours: number;
  prepay: HourlyPrepay;
}

export interface User {
  /** **لغةُ الحساب** (SPEC §٧٣-هـ المرحلة ٥) — العربيّةُ افتراضاً؛ بها تُكتب إشعاراتُه */
  language?: "ar" | "fr";
  /** **موعدُ حذف حسابه إن طلبه** (SPEC §59) — منه تُرسم شاشةُ الاستعادة. */
  deletion_due_at?: string | null;
  id: string;
  /** `null` نظرياً (المشرف) — والتطبيقان لا يريان إلا صاحبَهما. */
  phone: string | null;
  name: string;
  role: UserRole;
  /** كلُّ ما يملكه من أدوار — به يُقرَّر شكلُ زرِّ التبديل (SPEC §21). */
  roles: UserRole[];
  country_code: CountryCode;
  is_blocked: boolean;
  /** **حظرُ دور الراكب وحدَه** (SPEC §21.6، `0134`) — `null` مفتوح؛ والكبتنُ في الحساب نفسِه يبقى يعمل. */
  rider_blocked_at?: string | null;
  /** **حسابُ تجربة** (SPEC §٦٥-ج) — به وحدَه يُرسم «سوق التجربة» (§٧٤-أ/١٠). قراءةٌ لا يكتبها التطبيق. */
  is_test?: boolean;
  /** **بصمةُ صورته** (أمرُ المالك ١٦/١٢ الثاني) — `null` بلا صورة؛ تتغيّر مع كلِّ رفعٍ وحذف فتُعاد الصورةُ في رأس «حسابي» ودائرة الرئيسيّة.
   *  وغيابُها (خادمٌ أقدم) يرسم الحرفَ كما كان. */
  photo_rev?: string | null;
  /** **كلمةٌ مؤقّتةٌ وضعها المشرف** (البند ٩، SPEC §١٢٦) — `PasswordGate` يطلب تغييرها قبل أيِّ شيء */
  temporary_login?: boolean;
  /** **مدينةُ الراكب** (§١٣١) — `null` صريحةٌ ⇐ يُسأل مرّةً؛ وغيابُها (خادمٌ أقدم) لا يسأل */
  city_id?: string | null;
  phone_verified: boolean;
  /** **الرقمُ محجوزٌ ولا يُملَك** — من سجّل ببريده (قرارُ المالك 2026-08-31).
   *
   *  **ولا يُشتقّ من `phone_verified === false`**: لتلك معنيان — حسابٌ أُنشئ
   *  والمفتاحُ مطفأٌ للطوارئ (**كاملُ الصلاحية**)، وحسابٌ سجّل ببريده
   *  (**محدودٌ عمداً**) — والسطرُ المعروضُ لهما مختلف. */
  phone_pending: boolean;
  /** **السببُ والطريقُ لمن أُوقف** — أو `null` (حملةُ تأكيد الأرقام).
   *
   *  **ويُبنى في الخلفية لا هنا**: التطبيقُ لا يكتب عربيّةً لخطأٍ سمّاه
   *  الخادم. **ولا يُشتقّ من `phone_pending`**: ذاك حسابٌ **وُلد محدوداً**،
   *  وهذا **كان كاملاً فأُوقف** — ورسالتاهما مختلفتان. */
  suspension: { code: string; message: string } | null;
  /** بريدُه إن أثبته — و`null` تعني لا بريدَ مُثبَت. */
  email: string | null;
  /** تعلنه الراكبة عن نفسها (المرحلة 10-ج)؛ `null` = لم تعلن. */
  gender: "male" | "female" | null;
  /** ختمُ المشرف — للكبتن وحده، وفارغٌ عند الراكبة دائماً. */
  gender_verified_at: string | null;
  /** تفضيلُها الافتراضي لجنس الكبتن — يُنسخ إلى الرحلة عند الطلب. */
  ride_gender_preference: GenderPreference;
  created_at: string;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_at: string;
}

export interface AuthResponse {
  user: User;
  tokens: TokenPair;
}

/** جوابُ الدخول — إمّا جلسةٌ كاملة، وإمّا تحدٍّ ثانٍ **بلا توكن** (12-د).
 *
 * **مرآةٌ لازمة وإن لم يُسجّل راكبٌ عاملاً ثانياً قط**: حارسُ الخلفية على
 * **الحساب** لا على الدور، و`POST /auth/login` يردّ هذا الشكل لكلِّ من يناديه.
 * وكان هذا الملف يكتبه `AuthResponse` بـ`tokens` غير قابلةٍ للغياب — فحسابٌ
 * يحمل عاملاً كان يمرّ إلى `tokens.save(undefined)` بلا خطأٍ يُرى.
 */
export interface LoginResponse {
  totp_required: boolean;
  user: User | null;
  tokens: TokenPair | null;
  challenge_token: string | null;
  expires_in: number | null;
}

/** جوابُ `POST /auth/phone-check` — `new` ⇒ الرمز · `other_role` ⇒ الدخولُ يضيف الملفّ · `registered` ⇒ الدخولُ وحده. */
export interface PhoneCheck {
  status: "new" | "other_role" | "registered";
}

export interface ChallengeResponse {
  sent: boolean;
  expires_in: number | null;
  resend_after: number | null;
  /** القناةُ التي أُرسل فيها الرمز فعلاً — تقولها الشاشة لصاحبها. */
  channel: string | null;
  /** **العنوانُ مقنَّعاً** حين ذهب الرمزُ إلى البريد لأن واتساب تعذّر (أمرُ المالك ٢٠٢٦-١٢-٠٧) */
  sent_to?: string | null;
}

/** معاينةُ كوبونٍ كما ردّتها الخلفية (12-ز) — **لا تحسبها الشاشة**. */
export interface PromoPreview {
  code: string;
  discount_type: "percent" | "fixed";
  discount: string;
  fare_after: string;
  currency: Currency;
  /** **يُحسم عند قبول الكابتن** — `fare_after` هنا الأجرةُ كاملةً، وتنزل بعد القبول ولا ترتفع */
  on_accept?: boolean;
}

/** البقشيش (المرحلة 12-و) — **والخلفيةُ تقرّر أن يُعرض أصلاً**. */
export interface TipOptions {
  offered: boolean;
  currency: Currency;
  presets: string[];
  max_amount: string;
  given: Tip | null;
}

export interface Tip {
  id: string;
  ride_id: string;
  amount: string;
  currency: Currency;
  created_at: string;
}

export interface CountryConfig {
  /** **كم يستمرّ البحثُ عن كابتن** في هذا السوق بالثواني (إعدادُ التوزيع في اللوحة) — تقوله شاشةُ البحث */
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
  /** **الصحيحُ بلا كسور** (أمرُ المالك ٢٠٢٦-١١-١٩) — «8 د.ل» لا «8.000»؛ يقرؤه `registerCurrencies` */
  display_trim_whole?: boolean;
  features: Record<string, boolean>;
  vehicle_categories: VehicleCategory[];
  /** **وجوهُ ما يُطلب** بترتيبه (SPEC §٦٧) — منها تُسمّى الفئاتُ الجديدة. */
  ride_categories: RideCategoryFace[];
  /** بادئةُ الدولة وطولُ رقمها الوطني — من `core/phone.py` عبر `/config`. */
  dial_code: string;
  national_number_length: number;
  /** **بادئاتُ الجوّال** (أمرُ المالك ٢٠٢٦-١١-٢١) — من `core/phone.py`؛ وغيابُها (خادمٌ أقدم) لا يمنع شيئاً */
  mobile_prefixes?: string[];
  /** ساعاتُ هدوء الحملات ومنطقتُها (`FUTURE-FEATURES` 5) — تنشرها الخلفيةُ منذ
   *  المرحلة 8 ولم يكن هذا النوعُ يحملها، فلم تصل الشاشة. و`null` تعني «لم
   *  تُضبط بعد» فلا يُعرض رقمٌ لا مصدرَ له. */
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  quiet_hours_timezone: string | null;
  /** **حسابُ كليك المستقبِل لهذا السوق** — يُضبط من اللوحة، ويُقرأ هنا فلا
   *  يكتب التطبيقُ رقماً من عنده. **و`null` تعني «لم يُضبط»**: تُخفى القناةُ
   *  كلُّها حينها — شاشةٌ تطلب تحويلاً بلا رقمٍ تُنتج حوالةً ضائعة. */
  cliq_alias: string | null;
  /** المُحقِّقُ **لهذه الدولة** وقنواتُه (12-هـ) — لا مُحقِّقُ الدولة الافتراضية.
   *
   * قناةُ واتساب مفتاحُها per-country، فقراءةُ `auth.verification` وحدها تجعل
   * شاشةَ التسجيل تُعلن قناةً وترسل الخلفيةُ في أخرى.
   */
  verification: VerificationMethod;
  verification_channels: string[];
  /** طولُ الرمز **لهذه الدولة** (لا للافتراضية) — و`null` لمُحقِّقٍ لا يأخذ
   *  رمزاً منّا. نُقل `verification` إلى صفِّ الدولة في 12-هـ وبقي هذا يُقرأ
   *  من `auth`، فترسم الشاشةُ خاناتِ سوقٍ وتتحقق الخلفيةُ بطول سوقٍ آخر. */
  otp_length: number | null;
  /** **أيُعرض بابُ «سجّل ببريدك» في هذا السوق؟** — العقدُ والمفتاحُ معاً.
   *
   *  **وليس عضواً في `verification_channels`**: تلك تُثبت **ملكيةَ الرقم**،
   *  والبريدُ يُثبت البريد — وخلطُهما يفتح حساباً كاملَ الصلاحية برقمٍ لم
   *  يملكه أحد. */
  email_signup: boolean;
  /** **التقريبُ في هذا السوق** (SPEC §٧٠-ج/٢ و٦) — من `payment_settings` بعينه. **يُقرأ ليعرض التطبيقُ خطواتِ الوحدة ويفحص ما
   *  يكتبه الراكبُ بيده** (مبلغُ الشحن والتحويل: «مضاعفٌ للوحدة وإلا رُدّ») — **لا ليحسب به مبلغاً**: كلُّ مبلغٍ مقرَّبٍ يصل من
   *  الخلفية جاهزاً (§١٤). و`false` = كما كان حرفاً: لا خطوات ولا فحص. */
  rounding_enabled: boolean;
  /** **وحدةُ التقريب نصّاً بثلاث خانات** (`"0.500"`) — تُقرأ مشتعلةً وحدَها (`lib/rounding.ts`). */
  rounding_unit: string;
  /** **اتجاهُه** — مرآةٌ لما يُنشر؛ **ولا يقرؤه هذا التطبيق**: الأجرةُ تصل مقرَّبةً وسطرُ «تقريب» يقول فرقَها، والاتجاهُ يُضبط
   *  ويُقرأ في اللوحة. */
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

/** اتجاهُ التقريب — مرآةُ `RoundingMode` في الخلفية (`check:enums`). */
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
  /** نصُّ كل شرطٍ بالعربية — مفاتيحُها: required · type · min_length · max_length · min · max · choices */
  messages: Record<string, string>;
}

/** **وضعُ الضيف لكلِّ تطبيق** (SPEC §٧٦-ن/٤) — زرُّ «تجربة كضيف» حيث هو مشتعل */
export interface GuestModeConfig {
  rider: boolean;
  driver: boolean;
}

/** **تطبيقٌ وأين يُنزَّل** — الحزمةُ ليُسأل النظامُ «أمثبَّت؟»، والرابطُ لمن ليس عنده */
export interface AppLink {
  package: string;
  download_url: string;
}

export interface AppLinks {
  rider: AppLink;
  driver: AppLink;
}

/** **دولةٌ غيرُ سوقٍ في مُنتقي الهاتف** (أمرُ المالك ٢٠٢٦-١١-١٠، البند ٥) — مرآةُ `SignupCountryOut`. والعلمُ يُرسم من `code`. */
export interface SignupCountry {
  code: string;
  name: string;
  dial_code: string;
  state: SignupState;
}

export interface AppConfig {
  app: string;
  auth: AuthMethod;
  countries: CountryConfig[];
  /** **غيرُ الأسواق بحالها** — «قريباً» ثمّ «متوقفة»، والمخفيّةُ لا تُنشر */
  signup_countries: SignupCountry[];
  /** **مرآةٌ لما يُنشر لا لكلِّ عقد** — `check:config` يقابلها بحقول
   *  `expose_to_clients` في `registry.py` في الاتجاهين (٢٠٢٦-٠٩-٢٩). وكانت
   *  تحمل أربعةَ مزوّدين لا يُنشر منهم حقلٌ ولا يقرؤهم أحد، فأُزيلوا. */
  providers: {
    /** `ios_public_token` لحزمة iOS وحدَها، بلا قيود URL (SPEC §58). */
    mapbox?: { public_token?: string; ios_public_token?: string };
    firebase_auth?: {
      project_id?: string;
      api_key?: string;
      auth_domain?: string;
      app_id?: string;
    };
    fcm?: {
      project_id?: string;
      api_key?: string;
      app_id?: string;
      sender_id?: string;
      vapid_key?: string;
    };
  };
  /** الدولة التي تفترضها شاشاتُ ما قبل الدخول (لا منتقيَ دولٍ فيها). */
  default_country_code: CountryCode;
  /** **دولةُ الشبكة** (رأسُ Cloudflare) — أوّلُ تخمينٍ لمُختار الدولة؛ و`null` حين لا رأسَ أو لا سوقَ بها (§٧٤-أ/٤). */
  network_country: CountryCode | null;
  /** **دولةُ الشبكة خاماً** (SPEC §٧٦-ن/٦) — حرفان أيّاً كانت؛ و`null` بلا رأس. منها «خارج أسواقنا» */
  network_region: string | null;
  /** **رابطا تنزيل التطبيقين وحزمتاهما** (زرُّ «كن سائقاً»، أمرُ المالك ٢٠٢٦-١١-٠٢) — من إعدادات «الموقع» في اللوحة لا ثابتٌ هنا */
  app_links: AppLinks;
  /** **المظهرُ الموسميّ** (٢٠٢٦-١٢-١٠) — وضعُ الثلج في الافتتاحيّة، عامٌّ لا لدولة؛ وغيابُه = خادمٌ أقدم (لا يتغيّر المحفوظ) */
  seasonal?: SeasonalConfig;
  guest_mode?: GuestModeConfig;
  /** قواعدُ التحقق مُشتقّةً من مخططات الخلفية (SPEC ١٧.٣).
   *
   * **ولا نسخةَ منها مكتوبةً هنا**: حدٌّ يُكتب في التطبيق يفترق عن حدِّ المخطط
   * أوّلَ تعديل، فيمنع التطبيقُ ما تقبله الخلفيةُ أو يقبل ما ترفضه. ونصوصُها
   * من السجل المركزي نفسِه، فلا تختلف رسالةُ الشاشة عن رسالة الخادم.
   */
  validation: Record<string, Record<string, FieldRule>>;
  /** **أنصافُ أقطار البحث** من `geo` في الخلفية (§٦٢-ب/٤٨) — ورقةُ الطلب تقول نطاقَها منها، **ولا رقمَ يُكتب هنا**. */
  dispatch: { search_radius_km: number; max_search_radius_km: number; gendered_max_search_radius_km: number };
}

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface RidePackageQuote {
  eligible: boolean;
  reason: "ok" | "off" | "no_package" | "too_long" | "insufficient" | "surge_off" | "category";
  km_needed: string;
  km_left: string;
  max_trip_km: string;
}

/** **«رحلتك الأولى علينا»** (أمرُ المالك ٢٣/١٢) — أهي لصاحب الحساب الآن، وحدُّها، ونصُّ «مشغولون» كما ضُبط في اللوحة. */
export interface FirstRideOffer {
  available: boolean;
  max_amount: string | null;
  min_ride_km: string | null;
  currency: Currency | null;
  busy_message: string | null;
  /** يشمل كلَّ خدمات الرحلات — فتقولها التذكرة */
  all_services?: boolean;
}

/** ما تتحمّله TAXO من رحلةٍ وما يبقى على صاحبها — **من الخلفية** */
export interface FirstRideShare {
  covered_amount: string;
  due_amount: string;
  /** حدُّ العرض — يُكتب في اسمه */
  max_amount?: string | null;
}

/** **عرضٌ على هذا التقدير** (أمرُ المالك ٢٩/١٢) — القيمةُ وما يُدفع من الخادم وحدَه (§14) */
export interface ChosenOfferBrief {
  key: string;
  title: string | null;
  discount_type: string | null;
  discount_value: string | null;
  max_discount: string | null;
  /** يُطبَّق عند قبول كابتنٍ مشارك */
  on_accept: boolean;
  discount: string | null;
  due_amount: string | null;
  due_share: string | null;
}

/** العرضُ الذي ضغطه الراكب — وإن لم ينطبق فسببُه بجملةٍ وعرضٌ آخر ينطبق */
export interface ChosenOffer extends ChosenOfferBrief {
  applies: boolean;
  reason: string | null;
  other: ChosenOfferBrief | null;
}

export interface RideEstimate {
  /** رسمُ الحجز المضمون في سوقه — غائبٌ من خادمٍ أقدم، و`null` حيث لا ضمان */
  guarantee_fee?: string | null;
  /** العرضُ الذي ضغطه الراكب على هذا التقدير — غائبٌ من خادمٍ أقدم، و`null` لمن لم يختر */
  chosen_offer?: ChosenOffer | null;
  /** **كم تدفع TAXO من هذه الرحلة وكم يبقى على الراكب** — محسوبَين في الخلفية؛ و`null` حيث لا عرضَ ينطبق */
  first_ride?: FirstRideShare | null;
  /** والعرضُ على سعر المشاركة · وعلى حجزٍ لموعد (يُحجز له العرض) — وغيابُهما «لا ينطبق» */
  first_ride_share?: FirstRideShare | null;
  first_ride_booking?: FirstRideShare | null;
  /** **السعرُ مثبَّتٌ عشرَ دقائق** (§٨٨/١) — مع `lock_price` وحدَه */
  quote_id?: string | null;
  locked_until?: string | null;
  /** **ما ينقص المحفظةَ لتغطّي الأجرة** — محسوباً في الخلفية */
  wallet_shortfall?: string | null;
  country_code: CountryCode;
  vehicle_category: VehicleCategory;
  currency: Currency;
  distance_km: string;
  duration_min: string;
  /** **شكلُ مسار الأجرة نفسِه** `[[lng, lat], …]` (SPEC §١٠٢) — مع `with_route` و`rider_order_sheet_v2` وحدَهما، وإلا `null`. يُرسم ولا يُحسب منه شيء */
  route_geometry?: number[][] | null;
  /** **ما سيدفعه بلا خصم — مقرَّباً بقاعدة سوقه** (SPEC §٧٠-ج/٤). ومطفأً هو `priced_fare` حرفاً. */
  estimated_fare: string;
  /** **الأجرةُ المسعَّرةُ بدقّتها** (`0.001`) — **تُرسل وحدَها إلى معاينة القسيمة** (`validatePromo`): الخصمُ على الدقيقة ثمّ
   *  يُقرَّب الباقي مرّةً (§٧٠-أ/١٠). ومن يرسل المقرَّبَ بدلها يرى خصماً على غير ما سيُحسب. **ولا تُعرض** — المعروضُ مقرَّب. */
  priced_fare: string;
  /** **«العرضُ لا ينطبق على هذا المشوار»** (قرارُ المالك ١٨/١٢) — أجرةٌ قبل الخصم عند حدِّ العروض أو تحته؛ `null` غيرُ ذلك */
  offer_floor_note?: string | null;
  minimum_fare_applied: boolean;
  /** سعرُ المشاركة **محسوباً في الخلفية** (12-ي): الخصمُ والأجرةُ بعده.
   *
   *  و`null` تعني «لا مشاركةَ في هذا السوق» — وليست صفراً: صفرٌ في حقلِ مالٍ
   *  يُقرأ سعراً، والغيابُ يُقرأ غياباً. والتطبيقُ لا يضرب نسبةً في أجرةٍ
   *  ليصل إليهما (القسم 14). */
  share_discount: string | null;
  share_fare: string | null;
  /** شروطُ الوقوف كما ستُجمَّد لو طُلبت الرحلةُ الآن (§5.10).
   *
   *  **ومحلُّها التقديرُ لا `/config`**: الأربعةُ لكلِّ (دولة × فئة)، والتقديرُ
   *  هو الموضعُ الذي عُرفت فيه الفئة. ومنها تُصاغ الجملةُ التي يقرؤها الراكب
   *  **قبل** أن يقبل السعر — لا من ثابتٍ في التطبيق (القسم 14). */
  stop_fee: string;
  stop_free_minutes: number;
  stop_price_per_min: string;
  stop_max_wait_minutes: number;
  /** **رسمُ المطار للكبتن** (§٦٣-ج/٢) — **داخلٌ في `estimated_fare` أصلاً**، ويُنشر وحدَه ليُقال سطراً لا ليُجمع إليه.
   *  و`null` تعني «لا رسم» (لا مطارَ في الطرفين، أو السوقُ لم يُشعله) — لا صفراً يُقرأ رسماً. */
  airport_fee: string | null;
  /** **رسمُ الطرد للكبتن** (§٦٣-ج/٤) — كرسم المطار: **داخلٌ في `estimated_fare`** ويُنشر ليُقال سطراً. و`null` في غير تقدير طرد،
   *  **أو حيث الخدمةُ مخفيّة** (مفتاحٌ مطفأٌ أو رسمٌ صفر) — فطلبُها يُرفض. */
  parcel_fee: string | null;
  /** **«تسعيرة المناطق الوعرة»** (SPEC §٧٤-أ/٥) — **داخلٌ في `estimated_fare`**، ويُنشر ليُقال سطراً قبل الطلب. و`null` = سعرٌ موحَّد. */
  rugged_fee: string | null;
  /** **«تسعيرة ليلية» · «وقت ذروة» · «طقس»** (SPEC §١٤٥) — مجموعُها داخل السعر، وأسماءُ أسبابها تُقال قبل الطلب. و`null` بلا إضافة */
  surcharge_fee: string | null;
  surcharge_labels: string[] | null;
  /** **شروطُ الطرد بلفظ الخلفية** — تُعرض قبل الطلب ويُقرّ بها المرسل، **ولا تُكتب في الواجهة**. و`null` في غير تقدير طرد. */
  parcel_terms: string[] | null;
  /** **بالساعة** (§٦٣-ج/٥) — سعرُ الساعة وكيلومتراتُها وأقصى الساعات **في كلِّ تقدير**، لتقول ورقةُ الساعات «8.000 للساعة شاملةً
   *  15 كم» من الصفِّ الذي يُسعَّر منه. و`null` حيث الخدمةُ مطفأةٌ أو سعرُها صفر — فطلبُها يُرفض `hourly_unavailable`. */
  hourly_rate: string | null;
  hourly_km_per_hour: number | null;
  hourly_max_hours: number | null;
  /** **«تفاوض»** (SPEC §٩٢-ب) — **أقلُّ عرضٍ لهذه الرحلة** من الخلفية، ومعه نسبتُه والمبلغُ الثابتُ إن ضُبط وخطوةُ السوق.
   *  **وغيابُها «لا تفاوضَ هنا»** (السوقُ مطفأٌ أو الفئةُ خارجه) — فلا تُرسم الكتلة. */
  negotiation_minimum?: string | null;
  negotiation_min_percent?: number | null;
  negotiation_min_amount?: string | null;
  negotiation_step?: string | null;
  /** **باقةُ الكيلومترات** (SPEC §١٦٧) — أتصلح لهذه الرحلة وسببُها وكم تخصم وكم يبقى وحدُّ الرحلة؛ و`null` = لا باقاتَ تعنيك */
  package?: RidePackageQuote | null;
}

export interface RideVehicle {
  make: string;
  model: string;
  color: string;
  plate_number: string;
  category: VehicleCategory;
}

/** مركبةُ الكبتن كما تُرسم — **رسمٌ لا هوية** (`MapSkinOut` في الخلفية).
 *
 * **أربعةُ حقولٍ لا أكثر، وهذا هو العقد**: لا اسمَ ولا ندرةَ ولا سعر —
 * **لأن ما يُرى ويندر يصير معرّفاً** ينقض تجهيلَ §10. والمعرّفُ موجودٌ
 * ليُميَّز رسمان بلا مقارنةِ نصوصِ مسارات، لا ليُستعلَم به.
 *
 * **و`image_url` يحمل سابقةَ الـAPI** (`/api/v1/vehicle-skins/…/art/map`)،
 * لأن `<img src="/…">` يُبنى على **أصل الصفحة** لا على أصل الـAPI — وهما
 * مضيفان مختلفان هنا. و`lib/skin.ts` هو من يبني العنوانَ الكامل.
 */
export interface RideDriverSkin {
  skin_id: string;
  image_url: string;
  /** **يُضرب في الحجم الثابت المكتوب في `lib/skin.ts`** — يضبطه المشرف. */
  scale_percent: number;
  /** **العلويّةُ المرسومةُ تدور مع الاتجاه، والرندرُ الواقعيُّ لا يدور** —
   *  ويُقرأ من الصفّ **ولا يُستنتج من الندرة**. */
  rotates: boolean;
  /** **تأثيرُ فئة مجموعة ٢٠٢٦ على خريطة التتبّع** (أمرُ المالك ٢٠٢٦-١٢-١٦ الثاني) — بعد القبول وحدَه، و`null` بلا تأثير. */
  effect?: FxKey | null;
  /** **رقمُ المؤسِّس كما يُرسم بجانب سيارته** («#027») — يبنيه التطبيقُ من `RideDriver.founder_number`، لا يأتي من الخلفية. */
  founder_badge?: string | null;
}

export interface RideDriver {
  id: string;
  name: string;
  rating_avg: string;
  vehicle: RideVehicle | null;
  /** مركبتُه النشطة — **تصل بعد القبول**، و`null`/غيابٌ يعني «ارسم السيارةَ
   *  العامّة» **بلا أيِّ فرقٍ مرئيّ** (الشكلُ الثالثَ عشر). */
  skin?: RideDriverSkin | null;
  /** **«سفير TAXO»** (SPEC §١١١-د/٤) — شارةٌ بجانب اسمه */
  ambassador?: boolean;
  /** **«كابتن مؤسِّس #N»** (SPEC §١٤٤/١٠) — شارةٌ وإطارٌ ذهبيّ؛ غيابُه أو `null` لغير المؤسِّس */
  founder_number?: number | null;
  /** **أللكبتن عنوانُ كليك؟** (أمرُ المالك ٢٣/١١) — منطقيٌّ لا العنوان؛ `false` يُخفي كليك من شاشة الدفع (الخلفيةُ تردّها بلا عنوان)،
   *  و`true` يُظهر «ادفع بكليك» زرّاً واضحاً. وغيابُه (خلفيةٌ أقدم) لا يغيّر شيئاً عمّا كان. */
  accepts_cliq?: boolean;
}

/** وقفةٌ مفتوحةٌ كما يراها الطرفان (SPEC §5.10-ب).
 *
 * **والوقتُ يرسمه التطبيقُ محلياً والمبلغُ يأتي من الخلفية** (§14): الوقتُ حسابُ
 * وقتٍ والمالُ حسابُ مال. و`started_at` هي **نقطةُ البدء المقيسة** التي يعدّ
 * منها العدّادُ المحليّ — لا رقمٌ يصل مع كلِّ إطار.
 */
export interface RidePause {
  id: string;
  /** `pause` وقفةٌ في منتصف الرحلة · `arrival` انتظارٌ عند الوصول. */
  kind: string;
  started_at: string;
  waited_minutes: string;
  charge: string;
  free_minutes: number;
  /** تجاوزَ السقف — **يُنبَّه عنده ولا تُنهى الرحلة**. */
  over_max: boolean;
}

export interface Ride {
  id: string;
  rider_id: string;
  status: RideStatus;
  country_code: CountryCode;
  vehicle_category: VehicleCategory;
  currency: Currency;
  pickup: Coordinates;
  pickup_address: string | null;
  dropoff: Coordinates;
  dropoff_address: string | null;
  distance_km: string;
  actual_distance_km: string | null;
  duration_min: string;
  estimated_fare: string;
  final_fare: string | null;
  /** **ما تدفعه TAXO من الرحلة الأولى وما يبقى على الراكب** — و`null` لكلِّ رحلةٍ سواها */
  electronic_amount: string | null;
  due_amount: string | null;
  cancellation_fee: string | null;
  /** **مبلغٌ مستوفى لكبتنٍ آخر** يُسلَّم نقداً مع الأجرة (`CANCELLATION-FEE.md`
   *  §6-أ) — مجمَّدٌ لحظةَ الطلب، فهو **ما عُرض على الكبتن قبل أن يقبل**.
   *
   *  ووصولُه إلى بطاقة العرض شرطُ صحّة §6-أ نفسِه: من قَبِل وهو يعرف لا يشتكي،
   *  ومن لم يُرد رفض العرضَ بلا عقوبة. فحقلٌ يصل ولا يُرسم يُبطل القاعدةَ.
   *  و`null`/صفرٌ يعني «لا شيءَ محمول». */
  carried_cancellation_fee: string | null;
  commission_percent_at_ride: string;
  cancelled_reason: string | null;
  /** ما طُلب في هذه الرحلة من جنس الكبتن — **تفضيلُ الطلب لا جنسُ أحد**. */
  gender_preference: GenderPreference;
  driver: RideDriver | null;

  /** المشاركة (12-ي): نسبةُ الخصم **المجمَّدة** على هذه الرحلة، ومجموعتُها
   *  ومقعدُها فيها. وصفرُ النسبة يعني «رحلةٌ منفردة» — ولا عمودَ ثانٍ يخالفه.
   *
   *  **والنسبةُ لا تُضرب في التطبيق**: ما يُعرض من مال يصل محسوباً (القسم 14)،
   *  وهذه تُقرأ لسؤالٍ واحد: هل هذه رحلةٌ مشتركة. */
  share_discount_percent: string;
  share_group_id: string | null;
  share_seat: number;
  /** **أيُطلب رمزُ الرحلة قبل البدء؟** (§٦٢-ج/٥، RW4) — والرمزُ نفسُه من بابه (`getStartCode`)، لا في هذا التمثيل الذي يصل الطرفين. */
  start_code_required: boolean;

  /** **رحلةٌ لشخصٍ آخر** (§٦٣-ج/١) — `for_other` و`payer` يُنشران دائماً. **والاسمُ والرقمُ في أطوار القبول وحدَها**
   *  (`accepted` · `arrived` · `in_progress` · `at_stop`): `null` على العرض وبعد الانتهاء — **فغيابُهما لا يعني أن الرحلةَ لنفسه**،
   *  و`for_other` وحدَه يقول ذلك. والرقمُ E.164 كما طبّعته الخلفية. */
  for_other: boolean;
  payer: RidePayer;
  passenger_name: string | null;
  passenger_phone: string | null;
  /** **الطرد** (§٦٣-ج/٤) — النوعُ يُنشر دائماً، **والمستلمُ في أطوار القبول وحدَها** كالراكب الفعليّ: `null` على البحث وبعد
   *  الانتهاء، فغيابُه لا يعني أنها رحلةٌ عاديّة — `ride_type` وحدَه يقول ذلك. */
  ride_type: "standard" | "parcel" | "hourly";
  recipient_name: string | null;
  recipient_phone: string | null;
  recipient_address: string | null;
  /** **«أحضر غرضي»** (§٧٢-ج/١) — العلمُ دائماً، **والمستلمُ حينها من يسلّم الغرض** ووصفُه في أطوار القبول وحدَها. */
  parcel_fetch: boolean;
  parcel_item: string | null;
  /** **بالساعة** (§٦٣-ج/٥) — الساعاتُ المحجوزة، **والكيلومتراتُ المشمولةُ محسوبةً في الخلفية** (فلا تضرب الشاشةُ ساعاتٍ في
   *  كيلومترات)، ومن أين يُدفع المحجوزُ عند البدء. و`null` في غير رحلة الساعة — و`ride_type` وحدَه يقول أيّها. */
  hourly_hours: number | null;
  hourly_included_km: number | null;
  hourly_prepay_method: HourlyPrepay | null;
  /** **رحلةٌ من المشوار الثابت** (§٦٣-ج/٦) — سعرُها المجمَّد دُفع مقدّماً مع الاشتراك، **وتُسوّى من المحفوظ عند اكتمالها**: فلا
   *  قناةَ تُختار ولا زرَّ دفع. ومن الصفّ لا من المفتاح — رحلةٌ وُلّدت قبل الإطفاء تبقى مدفوعة. */
  commute: boolean;
  /** **بحثٌ موسَّعٌ اختارته هي** (§٦٤-ج/٤-٣) — «انتظري، نوسّع البحث» في RW3: دائرةٌ أوسع بين الكبتنات وحدهنّ، **فتقول شاشةُ البحث
   *  «نوسّع البحث» لا «نبحث»**. ومن الصفّ لا من المفتاح، **ولا عددَ ولا نصفَ قطرٍ يصل** (`APPROVALS-62` §٦-٢). */
  search_widened: boolean;
  /** **طريقةُ الدفع التي أُرسلت مع الطلب** (`design/PAYMENTS-UNCONFIRMED.md` §٢-١، SPEC §٦٤-ز) — و`null` حين لم تُرسل أو
   *  المفتاحُ مطفأ. **ومنها يُعاد الطلبُ بطريقته** («أقبل أي كبتن»): ما اختاره أوّلَ مرّةٍ لا يُسأل عنه ثانيةً. */
  payment_method_hint: PaymentMethod | null;

  /** **تفصيلُ الأجرة مجمَّداً من الخلفية** (R10، §٦٢-ج/٢٥) — مجموعُ `amount` يساوي `estimated_fare` ثمّ `final_fare` حرفاً.
   *  **يُرسم ولا يُجمع ولا يُضرب**: `quantity` لتسمية السطر وحدَها. وفارغٌ لرحلةٍ أقدمَ من التجميد. */
  fare_lines: FareLine[];

  // --- تعدد الوجهات (المرحلة 12-ب) ---
  stops: RideStop[];
  /** الوقفةُ المفتوحةُ الآن — و`null` تعني لا وقفة (§5.10-ب). */
  open_pause: RidePause | null;
  /** رسمُ الوقفات **حتى اللحظة** — يُقرأ أثناءها كما يُقرأ بعدها. */
  pause_charge: string;
  pause_price_per_min: string;
  pause_max_minutes: number;

  current_leg: number;
  /** رسمُ الانتظار **حتى اللحظة** — يصل محسوباً ويتجدد مع كل قراءة. */
  waiting_charge: string;
  stop_free_minutes: number;
  stop_price_per_min: string;
  stop_max_wait_minutes: number;
  /** رسمُ المحطة الواحدة **مجمَّداً**، و`stops_charge` حاصلُه في عددها.
   *  المجموعُ يأتي من الخلفية: الشاشةُ لا تضرب مالاً (§14). */
  stop_fee: string;
  stops_charge: string;
  /** **ما يعرضه عدّادُ الراكب قبل الأجرة النهائيّة** (مراجعةُ المال البند ٨، `rounding.rider_estimate`) — **مطفأً هو
   *  `estimated_fare` حرفاً** (ما عرضه العدّادُ قبل §٧٠، فلا تغيّرَ بلا إذن المالك)، **ومشتعلاً ما سيدفعه من التقدير**: المقدَّرةُ
   *  ناقصَ الخصم المجمَّد مقرَّبةً مرّةً — مضاعفٌ للوحدة. **يُرسم كما وصل** ولا يُحسب منه شيء (§14)؛ ولا يدخله انتظارٌ ولا وقفات. */
  rider_estimate: string;
  /** **«تفاوض»** (SPEC §٩٢) — سعرُ الراكب المعروضُ أثناء البحث، و`null` لطلبٍ بالسعر العاديّ */
  negotiation_offer: string | null;
  /** **ما اتُّفق عليه** — يُكتب عند القبول ويحلّ محلَّ التقدير؛ و`null` قبله أو بلا تفاوض */
  negotiated_fare: string | null;
  /** **«تعديل الوجهة» بنوع الرحلة** (SPEC §١٠٩-أ/٧) — والمفتاحُ والحالُ يُجمعان معه في `lib/destination-change.ts` */
  destination_editable: boolean;

  created_at: string;
  accepted_at: string | null;
  arrived_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
}

/** محطةٌ وسيطة ومعها **ما استحقّ عندها** — والمبلغُ محسوبٌ في الخلفية.
 *
 * الواجهةُ ترسم العدّاد من `arrived_at` (حسابُ وقت)، ولا تحسب مبلغاً
 * (حسابُ مال — القسم 14). فما تعرضه من رسمٍ هو `waiting_charge` كما وصل.
 */
export interface RideStop {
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

/** مكانٌ محفوظ — و`icon` نصٌّ محروسٌ في الخلفية لا `ENUM` في القاعدة. */
export type PlaceIcon = "home" | "work" | "star";

export interface SavedPlace {
  id: string;
  label: string;
  address: string | null;
  lat: number;
  lng: number;
  icon: string;
  created_at: string;
}

/** صفٌّ في سجل الرحلات — الرحلةُ **ومعها حالُ دفعها**.
 *
 * الملخّصُ مضمومٌ في الخلفية في استعلامٍ ثانٍ لا نداءٍ لكل صف
 * (`FUTURE-FEATURES` بند 19). **ونوعٌ مستقلٌّ عن `Ride`**: تلك تُبثّ في كل
 * إطار مقبس، فحملُها ملخّصَ دفعٍ عملٌ لا يقرؤه أحد هناك.
 */
export interface RideListItem {
  ride: Ride;
  has_open_dispute: boolean;
  payment_methods: PaymentMethod[];
  paid_amount: string;
  settlement: SettlementState;
}

export interface Payment {
  id: string;
  ride_id: string;
  method: PaymentMethod;
  provider: string | null;
  provider_payment_id: string | null;
  amount: string;
  currency: Currency;
  status: PaymentStatus;
  confirmed_by: string | null;
  confirmed_at: string | null;
  transaction_id: string | null;
  cliq_alias: string | null;
  cliq_reference: string | null;
  cliq_transfer_reference: string | null;
  cliq_reference_at: string | null;
  dispute_reason: string | null;
  disputed_at: string | null;
  resolution: string | null;
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
}

/** بطاقة دفع كليك: ما يُمسح، وما يُفتح، وما يُكتب (SPEC القسم 6.2). */
export interface CliqCharge {
  payment_id: string;
  alias: string;
  /** اسمُ الكابتن كما سُجّل (§١١٧/٢) */
  captain_name: string | null;
  reference: string;
  amount: string;
  currency: Currency;
  qr_payload: string;
  deep_link: string;
  transfer_reference: string | null;
  transfer_reference_at: string | null;
}

export interface CardOrder {
  cart_id: string;
  provider: string;
  purpose: string;
  status: "created" | "paid" | "failed" | "cancelled";
  amount: string;
  currency: Currency;
  redirect_url: string | null;
  failure_reason: string | null;
  transaction_id: string | null;
  created_at: string;
}

export interface RidePayments {
  ride_id: string;
  currency: Currency;
  final_fare: string | null;
  outstanding: string;
  settlement: SettlementState;
  /** **رسمُ إلغاءٍ سابقٌ يُسدَّد مع هذه الرحلة** (`CANCELLATION-FEE.md` §4/§5)
   *  — **بجانب `outstanding` لا داخله**: ذاك أجرةُ هذه الرحلة ومنها تُحسب
   *  العمولةُ ونصيبُ الكبتن. ويُعرض كي يعرف الراكبُ كم يسلّم نقداً. */
  cancellation_debt: string;
  payments: Payment[];
  cliq_charge: CliqCharge | null;
  card_order: CardOrder | null;
}

/** **حالُ بطاقةٍ في «رحلةٌ لم يكتمل دفعها»** (`design/PAYMENTS-UNCONFIRMED.md` §٦، SPEC §٦٤-ز) — مرآةُ `RiderUnconfirmedState`
 *  في `schemas/unconfirmed_payment.py` (`Literal` لا `StrEnum`): `awaiting_you` لم تُقِرّ أو بلا مرجع · `awaiting_captain`
 *  «لا يلزمك شيء» · `disputed` الكبتنُ قال «لم يدفع» · `payment_due` الأجرةُ مستحقّةٌ ولا صفَّ عليها («ادفع الآن»). */
export type RiderUnconfirmedState = "awaiting_you" | "awaiting_captain" | "disputed" | "payment_due";

/** بطاقةُ رحلةٍ لم يكتمل دفعُها — **كلُّ قيمةٍ من الخلفية كما هي**: المبلغُ نصٌّ بثلاث خانات لا يُحسب منه شيء (§14). */
export interface RiderUnconfirmedItem {
  /** فارغٌ لـ`payment_due` وحدَها — لا صفَّ حيّاً على الرحلة */
  payment_id: string | null;
  ride_id: string;
  completed_at: string;
  pickup_address: string | null;
  dropoff_address: string | null;
  /** **اسمُ الكبتن كما سجّله** — «ستظهر في بنكك باسم: …» لكليك (§٤-٢) */
  captain_name: string | null;
  amount: string;
  currency: Currency;
  method: PaymentMethod;
  state: RiderUnconfirmedState;
  status: PaymentStatus | null;
  /** «أقررتَ بالتسليم أمس 22:04» */
  declared_at: string | null;
  /** كليك: الاسمُ المستعارُ المجمَّد · مرجعُ TAXO (يُكتب في ملاحظة الحوالة) · ما أدخله الراكبُ ووقتُه */
  cliq_alias: string | null;
  cliq_reference: string | null;
  cliq_transfer_reference: string | null;
  cliq_reference_at: string | null;
  dispute_reason: string | null;
  blocks_at: string;
  blocks_requests: boolean;
}

/** ما ينتظر الراكبَ **الأقدمُ أوّلاً** — و`blocked` حكمُ «اطلب رحلة» نفسُه (٤٠٢ `unconfirmed_payment_blocked`). */
export interface RiderUnconfirmed {
  blocked: boolean;
  items: RiderUnconfirmedItem[];
}

export interface Wallet {
  owner_id: string;
  owner_type: "rider" | "driver";
  balance: string;
  currency: Currency;
  frozen: boolean;
  /** رسومُ إلغاءٍ عليه لم تُحصَّل — تُعرض **بجانب** الرصيد لا مطروحةً منه. */
  cancellation_debt: string;
  pending_compensation: string;
}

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
  | "tip"
  | "tip_payment"
  // **الستّةُ أُضيفت 2026-09-07**: كانت في الخلفية ولا يعرفها الراكب،
  // **فتُرسم بمفتاحها الإنجليزيّ في دفتر محفظته** — وهو أسوأُ من اللوحة:
  // المشرفُ يعرف المفاتيح، **والراكبُ لا يعرف شيئاً**.
  | "skin_purchase"
  | "referral_bonus"
  | "advance"
  | "advance_repayment"
  | "cancellation_fee"
  | "cancellation_compensation"
  // **الحجزُ المضمون** (§٦٣-ج/٣): رسمٌ يُحفظ ثمّ يُردّ، وتعويضُ اعتذار الكبتن — **وثلاثتُها تقع للراكب**
  | "guarantee_hold"
  | "guarantee_fee"
  | "guarantee_refund"
  | "guarantee_penalty"
  | "guarantee_compensation"
  // **المشوارُ الثابت** (§٦٣-ج/٦): المقدَّمُ يخرج من محفظته، **وما لم يُستعمل يعود رصيداً**؛ والحافزُ للكبتن ويُسمّى للعلّة أعلاه
  | "commute_prepay"
  | "commute_credit"
  | "commute_incentive"
  // **بين المدن** (§٦٣-ج/٧): المقعدُ يخرج من محفظته ويحفظه TAXO، **ويعود كاملاً** إن أُلغي قبل الانطلاق؛ وأجرةُ الكبتن له ويُسمّى للعلّة أعلاه
  | "intercity_hold"
  | "intercity_refund"
  | "intercity_earning"
  // **الاسترداد الأسبوعي** (§٦٣-ج/٨): دائنٌ له **من TAXO** في اليوم الأخير من أسبوعه — لا يُخصم من كبتن
  | "cashback"
  | "goal_reward"
  | "loyalty_reward"
  | "rider_plan_payment"
  // **التقريب** (§٧٠-ج/٦): زائدُ «سدّد كلَّه» يُردّ إلى محفظة صاحبه قيداً صريحاً — يقع للكبتن، ويُسمّى للعلّة أعلاه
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

export interface WalletTransaction {
  id: string;
  owner_id: string;
  owner_type: "rider" | "driver";
  type: WalletTransactionType;
  amount: string;
  balance_after: string;
  currency: Currency;
  ride_id: string | null;
  reference: string | null;
  created_at: string;
}

export interface TopupRequest {
  id: string;
  owner_id: string;
  method: "cliq" | "cash" | "card";
  amount: string;
  currency: Currency;
  reference: string | null;
  note: string | null;
  status: "pending" | "confirmed" | "rejected";
  transaction_id: string | null;
  created_at: string;
  processed_at: string | null;
}

export interface CliqTopup {
  cart_id: string;
  amount: string;
  currency: Currency;
  status: "created" | "paid" | "failed" | "cancelled";
  qr_payload: string | null;
  deep_link: string | null;
  transaction_id: string | null;
}

export interface TransferRecipient {
  phone: string;
  /** **مخفيٌّ جزئيّاً لمستلمٍ في دولةٍ أخرى** («سارة ب.») — والخلفيةُ هي التي تخفيه */
  name: string;
  country_code?: CountryCode | null;
  /** مستلمٌ في دولةٍ أخرى (أمرُ المالك ٢٠٢٦-١١-٢٢) — فالمبلغُ الواصلُ بعملته من `quoteTransfer` */
  cross?: boolean;
}

/** **عرضُ التحويل بين الدول** — كلُّ طرفٍ بعملته (`send` · `receive`)، محسوبٌ في الخلفية. */
export interface CrossQuote {
  recipient_name: string;
  recipient_country: CountryCode;
  /** `balance_after` رصيدُك بعده من الخلفية، و`null` حين لا يكفي */
  send: { currency: Currency; amount: string; fee: string; total: string; balance_after: string | null };
  receive: { currency: Currency; amount: string };
  rate: string;
  fee_percent: string;
  rate_set_at: string;
}

export interface SavedCard {
  id: string;
  provider: string;
  brand: string | null;
  last4: string;
  expiry_month: number;
  expiry_year: number;
  is_default: boolean;
  created_at: string;
}

export interface Rating {
  id: string;
  ride_id: string;
  rater_type: "rider" | "driver";
  stars: number;
  comment: string | null;
  tags: RatingTag[];
  created_at: string;
}

/** وسومُ R10 — مرآةُ `RatingTag` في الخلفية (`check:enums`). */
export type RatingTag = "safe_driving" | "clean_car" | "friendly" | "fast_arrival" | "knows_way";

/** صنفُ سطرِ تفصيل الأجرة — مرآةُ `FareLineKind` في الخلفية (`check:enums`). */
export type FareLineKind =
  | "base"
  | "distance"
  | "time"
  | "stops"
  | "minimum"
  | "waiting"
  | "pause"
  | "airport_fee"
  | "parcel_fee"
  | "hourly"
  | "hourly_extra_km"
  | "hourly_extra_time"
  | "commute"
  // **التقريب** (§٧٠-ج/٤): فرقُ تقريب ما على الراكب — **موجبٌ أو سالب**، فتُجمع السطورُ إلى الأجرة النهائيّة حرفاً
  | "rounding"
  // **«تسعيرة المناطق الوعرة»** (SPEC §٧٤-أ/٥): زيادةُ ولاية الانطلاق الموسومة «وعرة» — داخل الأجرة، **وقبل التقريب**
  | "rugged"
  // **«سعر متفاوض عليه»** (SPEC §٩٢-ج): سطرٌ واحدٌ مكانَ أسطر الطريق — والانتظارُ والوقفاتُ فوقه
  | "negotiated"
  | "experiment"
  | "plan_discount"
  // **خصمُ عرض الراكب حين يتحمّله الكبتن** (SPEC §١١٤-د) — سالبٌ داخل الأجرة، ولا صفَّ `promo` له
  | "offer_discount"
  // **«تسعيرة ليلية» · «وقت ذروة» · «طقس»** (SPEC §١٤٥) — نسبٌ على أجرة الطريق بعد سقوفها، سطرٌ لكلِّ سبب
  | "night_rate"
  | "peak_rate"
  | "weather_rate";

/** **العرضُ المقابلُ من الكبتن** (§٩٢-أ/٣) — من يعرض بلا رقمٍ ولا صورة قبل الإسناد، ومهلتُه بالثواني من الخلفية. */
export interface NegotiationCounter {
  amount: string;
  expires_in_seconds: number;
  driver: { name?: string; rating?: string | null; vehicle?: string | null; color?: string | null };
}

/** **حالُ «تفاوض» على رحلة** — لاستعادة الشاشة بعد انقطاع (`GET /rides/{id}/negotiation`). */
export interface NegotiationState {
  offer: string | null;
  negotiated_fare: string | null;
  counter: NegotiationCounter | null;
}

export interface FareLine {
  kind: FareLineKind;
  amount: string;
  quantity?: string | null;
}

/** كبتنٌ قريبٌ على الخريطة الحرّة — **مجهَّلٌ بحكم §10**.
 *
 * **و`skin` تُقرأ وتُرسم** (قرارُ المالك 2026-08-22). والحمايةُ ليست في صمت
 * هذه المرآة بل في **الخلفية**: `publishable_skin_for` لا تُرسل نادرةً هنا
 * أبداً — تُرسل النشطةَ إن كانت `visible_before_accept`، **وإلّا البديلَ
 * المنشور**، وهو **أشيعُ ما يُملَك** (مركبةُ الهدية) فلا يفرّق من يعدّ
 * السيارات. **ولا تُرسل `null` لمن هو على الخريطة**: غيابُها يقول «عنده
 * نادرة» — وهو الشكلُ الثالثَ عشر بعينه.
 *
 * **ولمَ لا تُترك مسقَطة**: حقلٌ ينتقل على السلك ولا يقرؤه أحدٌ **بابٌ بلا
 * زرّ** — وهو الشكلُ الذي بُني له `check:doors` في هذا المشروع.
 */
export interface NearbyDriver {
  ref: string;
  lat: number;
  lng: number;
  heading: number | null;
  vehicle_category: VehicleCategory;
  skin?: RideDriverSkin | null;
}

export interface Device {
  id: string;
  device_id: string;
  platform: "ios" | "android" | "web";
  is_active: boolean;
  last_seen_at: string | null;
  created_at: string;
}

export interface NotificationPreferences {
  marketing_push_enabled: boolean;
  /** **«نغمة الإشعارات»** (ج/١، ٢٠٢٦-١١-١٧) — غائبةٌ في خادمٍ أقدم */
  notification_tone?: string;
  tones?: string[];
}

/** حالُ حجزٍ مجدول (12-ط) — **ثلاثٌ ولا رابعة**: ما جرى بعد التسليم تقوله
 *  الرحلةُ نفسُها، فلا `fulfilled` هنا ولا `no_driver`. */
export type BookingStatus = "pending" | "dispatched" | "missed" | "cancelled";

/** **مجموعتا «رحلاتي»** (§٦١-ط/١) — تصفّيان في الخلفية؛ و«الكل» بلا مرشّح، و«مجدولة» بابُ الحجوز. */
export type RideGroup = "completed" | "cancelled";

/** **بطاقةُ «حسابي»** (R15، §٦١-ط/٢): رحلاتُه المكتملة، ومتوسّطُ ما قيّمه به الكباتن — **`null` بلا تقييم**. */
export interface RiderSummary {
  completed_rides: number;
  rating_avg: string | null;
  ratings_count: number;
}

/** **المسارُ الذي سارته الرحلة** (`GET /rides/{id}/route`، §٦٢-ج/١١) — `[lng, lat]` كـ`route-line`، **وفارغٌ حين صمت
 *  تطبيقُ الكبتن** فلا يُرسم خطّ. و`truncated` يقول إن الذيلَ قُصّ عند سقف الخلفية. */
export interface RecordedRoute {
  points: number[][];
  truncated: boolean;
}

/** **كم رحلةً أكمل كبتنُ الرحلة الجارية** (`GET /rides/{id}/driver/stats`، R08 «2,140 رحلة»، §٦٢-ج/٢٧). */
export interface RideDriverStats {
  completed_rides: number;
}

/** سؤالٌ وجوابُه كما يكتبهما المشرفُ في «الموقع» (`site_settings.faq`) — **والترتيبُ من الحقل لا من موضع العنصر**. */
export interface FaqItem {
  q: string;
  a: string;
  order?: number;
}

/** **ما تقرؤه «المساعدة والدعم» من `GET /public/site`** (§٦٢-ج/١٦) — **حقلان من حمولةٍ أوسع بقصد**: الصفحةُ التعريفيةُ
 *  تقرأ الباقي، والتطبيقُ لا يعلن مرآةً لما لا يقرؤه. والبابُ عامٌّ بلا جلسة، **والمحتوى من اللوحة لا من التطبيق**. */
export interface SiteHelp {
  support_email: string;
  faq: FaqItem[];
}

export interface Booking {
  id: string;
  status: BookingStatus;
  scheduled_at: string;
  vehicle_category: VehicleCategory;
  gender_preference: GenderPreference;
  payment_method_hint: PaymentMethod | null;
  pickup_lat: number;
  pickup_lng: number;
  pickup_address: string | null;
  dropoff_lat: number;
  dropoff_lng: number;
  dropoff_address: string | null;
  /** **تقديرٌ لحظةَ الحجز لا أجرة**: تُحسب عند التنفيذ (القسم 5.11). */
  estimated_fare_at_booking: string | null;
  currency: Currency;
  ride_id: string | null;
  /** مقروءةٌ من الرحلة — لا عمودٌ على الحجز. */
  ride_status: RideStatus | null;
  /** **ينتظر اختيارَها** (§٦٤-ج/٤-١) — حجزٌ نسائيٌّ حلّ وقتُه والخدمةُ متوقّفة: **لم يُطلب**، وبطاقتُه تعرض «اطلبيها بأي كبتن»
   *  و«ألغي الحجز». **ومشتقٌّ في الخلفية** (حالٌ منتظرة · أُعلمت · تفضيلٌ نسائيّ · الخدمةُ مطفأة) — فإن عادت الخدمةُ صار `false`. */
  awaiting_choice: boolean;
  cancelled_at: string | null;
  created_at: string;
  /** **«رحلتك الأولى علينا» محجوزةٌ لهذا الموعد** — ما تتحمّله TAXO وما يبقى عليه من التقدير؛ `null` بلا عرض */
  first_ride?: FirstRideShare | null;
  // ---- الحجزُ المضمون (§٦٣-ج/٣) — **ولا يُعرض شيءٌ منها حيث المفتاحُ مطفأ**
  guaranteed: boolean;
  /** **الرسمُ المجمَّدُ لحظةَ الحجز** — لا رقمَ قبله: لا بابَ عامٌّ ينشر الرسمَ قبل أن يُحجز. و`null` لحجزٍ غيرِ مضمون. */
  guarantee_fee: string | null;
  /** **أين مالُه**: محفوظٌ عند TAXO · وصل الكبتن · عاد إليه. **حقلٌ لا اتحادٌ مسمّى بقصد**: القيمُ ثوابتُ في
   *  `services/guarantees.py` لا `StrEnum`، فاتحادٌ باسمٍ يخلط `held` بقيمٍ يعرفها `check:enums` من تعداداتٍ أخرى. */
  guarantee_state: "held" | "paid" | "refunded" | null;
  /** **اسمُ الكبتن المحجوز** — كما يراه في بطاقة الكبتن، ولا شيءَ غيرُه. */
  captain_name: string | null;
}

// ---- المشوارُ الثابت — اشتراكُ الراكب (§٦٣-ج/٦)

/** **خطّةُ المشوار** كما تُرسل للتسعير وللشراء (`CommutePlanIn`) — والحمولةُ نفسُها للبابين، فالسعرُ المعروضُ سعرُ ما يُشترى.
 *  **والأيامُ قناعُ بتاتٍ بترتيب `weekday()` في الخلفية**: الإثنين 1 · الثلاثاء 2 · الأربعاء 4 · الخميس 8 · الجمعة 16 · السبت 32 ·
 *  الأحد 64. والوقتان «HH:MM:SS» بساعة السوق، والبدءُ «YYYY-MM-DD» **من الغد على الأقل** (والخلفيةُ ترفض غيرَه ٤٢٢ بنصّها). */
export interface CommutePlan {
  pickup: Coordinates;
  dropoff: Coordinates;
  pickup_address: string | null;
  dropoff_address: string | null;
  weekdays: number;
  go_time: string;
  return_time: string | null;
  starts_on: string;
}

/** **تسعيرُ المشوار — كلُّ رقمٍ من الخلفية** (§14): سعرُ الرحلة الواحدة مجمَّداً للشهر، وعددُ الرحلات، والمجموعُ الذي يُخصم من
 *  المحفظة، **ونسبةُ الخصم تُقرأ «وفّرتَ 10٪» ولا تُضرب هنا**. وآخرُ يومٍ في الشهر محسوبٌ هناك كذلك. */
export interface CommuteQuote {
  discount_percent: string;
  price_per_ride: string;
  rides_total: number;
  total: string;
  ends_on: string;
  currency: Currency;
}

/** **اشتراكُ مشوارٍ** كما يراه صاحبُه (`CommuteOut`) — يُقرأ ولو أُطفئت الخدمةُ بعده: مالُه مدفوعٌ ومحفوظ. */
export interface Commute {
  id: string;
  /** **حقلٌ لا اتحادٌ مسمّى بقصد** — ثوابتُ في `models/rider_subscription.py` لا `StrEnum` (علّةُ `Booking.guarantee_state`). */
  status: "active" | "ended" | "cancelled";
  pickup_address: string | null;
  dropoff_address: string | null;
  weekdays: number;
  go_time: string;
  return_time: string | null;
  starts_on: string;
  /** **يمتدّ بكلِّ يومٍ يُعلَّق** — إلى أوّل يومٍ من أيامه بعد آخرها. */
  ends_on: string;
  discount_percent: string;
  price_per_ride: string;
  rides_total: number;
  /** ما اكتمل حتى الآن — **وما بقي يعود رصيداً** عند النهاية أو الإلغاء. */
  rides_done: number;
  amount_paid: string;
  currency: Currency;
  suspended_days: string[];
  /** **اسمُ الكبتن المعتمد** — و`null` ما دام لم يعتمده أحد. */
  captain_name: string | null;
}

// ---- بين المدن — رحلاتٌ يعلنها الكباتن بمقاعدَ تُحجز (§٦٣-ج/٧)

/** **مسارٌ بين مدينتين** كما يضيفه المالك (`RouteOut`) — بنقطتي تجمّعٍ يُلتقى فيهما، لا عنوانِ كلِّ راكب. **والسعران من الخلفية**
 *  نصّاً بثلاث خانات، ولا يُحسب منهما شيءٌ هنا (§14). */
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

/** **رحلةٌ معلَنة** (`TripOut`) — **السعران مجمَّدان عليها لحظةَ أعلنها الكبتن**، فتعديلُ المسار بعدها لا يمسّها. والمقاعدُ عددان
 *  من الخلفية (المعروضةُ والمحجوزة) — **والمتاحُ فرقُهما عدّاً لا مالاً**. و`status` **نصٌّ لا اتحادٌ مسمّى بقصد**: عمودٌ نصّيٌّ بقيدٍ في
 *  القاعدة لا `StrEnum` (علّةُ `Booking.guarantee_state`). و`passengers` فارغةٌ للراكب دائماً — **لا يرى الراكبُ ركّابَ غيره**. */
export interface IntercityTrip {
  id: string;
  route: IntercityRoute;
  departs_at: string;
  seats_offered: number;
  seats_booked: number;
  min_seats: number;
  price_car: string;
  price_seat: string;
  currency: Currency;
  status: "open" | "departed" | "completed" | "cancelled";
  passengers: Array<{ name: string; seats: number; phone: string | null }>;
  /** **ثمنُ كلِّ خيارٍ متاحٍ كما سيُدفع** (0263) — مقاعدُ أو السيارةُ كاملة، و«رحلة مجانية علينا» مطروحةٌ حيث تنطبق. لا يُضرب سعرٌ في عددٍ هنا */
  quotes?: IntercityQuote[];
}

export interface IntercityQuote {
  seats: number;
  whole_car: boolean;
  amount: string;
  first_ride_cover: string;
  due: string;
}

/** **حجزُ راكبٍ** (`BookingOut`) — المقاعدُ **من المحفظة مقدّماً** (`wallet`)، أو السيارةُ كاملةً **نقداً للكبتن** (`cash`). و`amount`
 *  **المبلغُ كما حسبته الخلفيةُ لحظةَ الحجز** — لا يُضرب سعرٌ في عددٍ هنا. والحالُ نصٌّ بقيدٍ في القاعدة (علّةُ `IntercityTrip.status`). */
export interface IntercityBooking {
  id: string;
  trip: IntercityTrip;
  seats: number;
  whole_car: boolean;
  amount: string;
  /** ما تحمّلته TAXO، وما دفعه الراكبُ أو يدفعه (0263) */
  first_ride_cover?: string;
  due?: string;
  payment: "wallet" | "cash";
  status: "booked" | "cancelled" | "refunded" | "completed";
}

/** **الاسترداد الأسبوعي** (§٦٣-ج/٨) — ما يُرسم بجانب النار في الرئيسية (`GET /me/cashback`).
 *
 * **`enabled: false` وحدَه** حيث الخدمةُ مطفأةٌ في سوقه أو مبلغُها صفر — والحقولُ الباقيةُ `null` فلا يُرسم شيء. **والمبلغُ من الخلفية
 * مجمَّداً على سلسلته** (أو مبلغُ السوق حيث لا سلسلة)، لا يُحسب هنا. و`friday`: اليومُ جمعةٌ في سوقه — لا تُطلب ولا تقطع. */
export interface WeeklyCashback {
  enabled: boolean;
  days_required: number | null;
  days_done: number | null;
  days_left: number | null;
  amount: string | null;
  currency: Currency | null;
  rode_today: boolean;
  friday: boolean;
}


/** صفٌّ في صندوق الوارد (9-ب).
 *
 * **و`kind` هو `data.type` نفسه**، فالنقرُ على الصف والنقرُ على إشعار نظام
 * التشغيل يفتحان الشاشةَ ذاتها — لا خريطتان تفترقان. و`title`/`body` لدرج
 * النظام حين يكون التطبيق مغلقاً؛ وما تعرف الشاشةُ صياغتَه تصوغه من `data`.
 */
export interface UserNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  data: Record<string, string> | null;
  read_at: string | null;
  created_at: string;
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

// ------------------------------------------------- حوافزُ الإحالة (تعميمُ 12-ح)

/** أين وصلت إحالةٌ واحدة — **حقائقُ لا جملةُ حالة**: النصَّ تبنيه الشاشة. */
export interface ReferralStage {
  id: string;
  created_at: string;
  /** برنامجُ هذا الصف — **من دور المُحال**، فالرمزُ واحدٌ يخدم الاثنين. */
  referral_type: string;
  driver_approved: boolean;
  has_subscription: boolean;
  /** **علاوةٌ لا شرط**: وسمُها يزيد المبلغَ ولا يمنع الدفع. */
  female_verified: boolean;
  rides_done: number;
  rides_required: number;
  qualifies: boolean;
  rewarded: boolean;
  /** استحقّت ولن تُدفع لأنها فوق سقف الشهر — **يُقال صراحةً لا يُصمت عنه**. */
  over_monthly_cap: boolean;
  reward_amount: string | null;
  reward_currency: string | null;
  rewarded_at: string | null;
}

/** سياسةُ برنامجٍ واحد — والمبلغان مختلفان لأن قيمةَ الحسابين مختلفة. */
export interface ReferralProgram {
  referral_type: string;
  enabled: boolean;
  reward_amount: string;
  required_rides: number;
  /** تُضاف إلى `reward_amount` حين تكون المُحالةُ موثَّقةَ الجنس — لا تحلّ محلَّه. */
  female_bonus_amount: string;
  /** **المُحصَّلُ (الأساسُ + العلاوة) من الخلفية** — لا يُجمع هنا: جمعُ المال
   *  في الواجهة تمريرٌ له عبر عائم، وقد أخرج «٨» بلا كسورٍ بجانب «٥٫٠٠٠». */
  female_total_amount: string;
  /** `null` = بلا سقف. */
  monthly_cap: number | null;
}

/** قسمُ الإحالة في الحساب. **و`reward_amount === "0"` تعني «لم يُحدَّد»**
 *  فلا تعرض الشاشةُ مبلغاً ولا تَعِد به — وعدٌ بمالٍ لم يقرّره أحدٌ أسوأ من صمت. */
export interface MyReferrals {
  code: string;
  programs: ReferralProgram[];
  /** كم دُفع له هذا الشهر — يُقارَن بـ`monthly_cap` **قبل أن يدعو**. */
  paid_this_month: number;
  total_rewarded: string;
  referrals: ReferralStage[];
}

// ═══════ بلاطاتُ الخدمات واللافتات (الترحيلة `0063`) ═══════
//
// **تُدار من اللوحة لا تُخبز**: إضافةُ خدمةٍ أو لافتةٍ **بلا نشر**.
// **والتصفيةُ في الخلفية**: الجمهورُ والسوقُ والنافذة — فثلاثةُ تطبيقاتٍ
// تسأل السؤالَ نفسَه ولا تحسبه ثلاث مرّات.

export type ServiceTileStatus = "soon" | "active" | "hidden";
export type BannerLinkKind = "internal" | "external" | "none" | "in_app_review";

export interface ServiceTile {
  id: string;
  key: string;
  title: string;
  subtitle: string | null;
  /** اسمُ أيقونةِ lucide كما تكتبه اللوحة. */
  icon: string;
  status: ServiceTileStatus;
  /** `null` مع «قريباً» — وهي **تُقرأ ولا تُنقر**. */
  destination: string | null;
  /** **محسوبةٌ في الخلفية**: ساعةُ الجهاز يملكها صاحبُه. */
  is_new: boolean;
}

export interface PromoBanner {
  id: string;
  title: string;
  body: string | null;
  /** **الرقمُ الكبير** («30%»، §٦٢-ج/٢٦) — نصٌّ قصيرٌ يكتبه المشرف، و`null` لافتةٌ بلا رقم. */
  headline: string | null;
  /** **أيقونةُ lucide** — زخرفيّةٌ بجانب النصّ، وهي غيرُ صورة اللافتة:
   *  الصورةُ بايتاتٌ تُجلب من `/storefront/banners/{id}/image` (منذ 08-31)،
   *  **ولا حقلَ يقول «لها صورة»** — الطلبُ نفسُه هو الجواب.
   *
   *  **وكان هنا `image_url: string | null`** ونُزع في 2026-09-07: **الخلفيةُ
   *  لا تنشره ولا قارئَ له في هذا التطبيق**، وأخوه في تطبيق الكبتن لا يحمله.
   *  **ومرآةٌ بلا مُرسِلٍ تُقرأ ميزةً قائمة** — من يفتح النوعَ يظنّ العنوانَ
   *  يصل فيبني عليه `<img src>`، **فيرسم صورةً مكسورة**. */
  icon: string | null;
  link_kind: BannerLinkKind;
  link: string | null;
  /** نصُّ لسان الزرّ من الصفّ — و`null` «التفاصيل» (أو «قيّم الآن» لإعلان التقييم) */
  cta_label?: string | null;
}

/** عرضُ اشتراكٍ حيٌّ **لهذا الكبتن بعينه** — يُعرض في صندوق اللافتات نفسِه.
 *
 * **ولا كيانَ ثانياً بجانب `promo_banners`** (قرارُ المالك 2026-09-07):
 * الصندوقُ واحدٌ، ومصدراه اثنان — **صفوفٌ يكتبها المشرف**، **وعرضٌ يُحسب
 * لكلِّ كبتنٍ على حدة** بجمهوره وحدِّه وميزانيته.
 *
 * **والأرقامُ تصل محسوبةً ولا تُطرح هنا** (§14): `price` و`price_after`
 * عمودان، **و«مجاناً» كلمةٌ في `free` لا رقمٌ صفر يُقرأ خطأً**.
 *
 * **و`null` للراكب دائماً**: الاشتراكُ للكبتن وحدَه — والحقلُ مُصرَّحٌ في
 * التطبيقين لأن الصندوقَ مكوّنٌ واحدٌ **متطابقٌ بايتاً**، ونسختان تفترقان
 * أوّلَ تعديل. */
export interface StorefrontOffer {
  /** **اسمُ العرض كما كتبه المشرفُ في اللوحة** — لا نصٌّ مؤلَّفٌ في الشيفرة. */
  name: string;
  plan_name: string;
  price: string;
  price_after: string;
  currency: Currency;
  free: boolean;
}

export interface Storefront {
  tiles: ServiceTile[];
  banners: PromoBanner[];
  offer: StorefrontOffer | null;
}

// ------------------------------------------- رابطُ التتبّع العامّ (§٦٣-ج/١)

/** **ما يراه من يفتح رابطَ التتبّع بلا دخول** (`PublicTrackOut`) — أقلُّ ما يكفي: اسمُ الكبتن وسيارتُه ولوحتُها وموقعُه.
 *
 *  **والحالُ اتحادٌ داخل الحقل لا نوعٌ باسمه** — كـ`AppVersion.state`: مرآةُ `Literal` في المخطَّط لا `StrEnum`، وبعضُ
 *  أعضائها (`searching` · `arrived`) أسماءُ أطوارٍ في `RideStatus` بالمصادفة. **و`ended` لا يحمل شيئاً معه** — الرابطُ
 *  يتوقّف بانتهاء الرحلة. ولا رقمَ الطالب ولا محفظتَه في أيِّ حال. */
export interface PublicTrack {
  state: "searching" | "coming" | "arrived" | "riding" | "ended";
  captain_name: string | null;
  vehicle: { make: string; model: string; color: string; plate_number: string } | null;
  position: Coordinates | null;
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

/** وثيقةٌ يلزم قبولُها قبل إنشاء حساب — **بمعرّفها ونصِّها معاً**.
 *
 * **والمعرّفُ يُرسَل لا `true`**: علامةٌ منطقيةٌ تقول «وافق» ولا تقول **على
 * ماذا**، فتستنتج الخلفيةُ «المنشورَ الآن» — **ونشرةٌ تقع بين القراءة
 * والإرسال تكتب موافقةً على نصٍّ لم يُقرأ**.
 */
/** **وثيقةٌ تنتظر إعادةَ قبوله** (SPEC §٧٦-ع/٧ البند ٣) — مرآةُ `PendingPolicyOut`. **و`changes_*` محسوبةٌ في الخلفية**: أسطرُ
 * المنشورة التي ليست في آخر ما قبل (بلا سطرٍ تغيّر تاريخُه وحدَه)؛ و`null` حين لا قديمَ يُقارن. */
export interface PendingPolicy {
  id: string;
  doc_type: "privacy_policy" | "terms_of_use";
  version: number;
  published_at: string | null;
  accepted_version: number | null;
  accepted_at: string | null;
  body_ar: string;
  body_fr: string | null;
  body_en: string | null;
  changes_ar: string[] | null;
  changes_fr: string[] | null;
  /** **الإنجليزيّ** — يُنشر ولا واجهةَ إنجليزيّةَ في التطبيق اليوم فلا يُعرض */
  changes_en: string[] | null;
}

export interface RequiredPolicy {
  id: string;
  doc_type: "privacy_policy" | "terms_of_use";
  app: string;
  version: number;
  body_ar: string;
  published_at: string | null;
  /** **النصُّ الفرنسيّ** (SPEC §٧٤-ل/١) — لمن لغتُه الفرنسيّة؛ وفارغٌ فالعربيّ */
  body_fr?: string | null;
  /** **الإنجليزيّ** (SPEC §٧٦/٣) — يُنشر في البابين؛ ولا واجهةَ إنجليزيّةَ في التطبيق اليوم فلا يُعرض */
  body_en?: string | null;
}

/** طلبُ إغلاق الحساب (٢٠٢٦-٠٩-٠٧) — **البابُ نفسُه الذي يستعمله الكبتن**.
 *
 * **ولا نوعَ ثانٍ لشكلٍ واحد**: `‎/account/deactivation` واحدٌ للدورين، فما
 * يصل هنا هو ما يصل هناك حرفاً — **ونسختان تفترقان أوّلَ حقلٍ يُضاف**.
 */
export interface DeletionState {
  /** `null` = لا طلب. والموعدُ بعد 30 يوماً من الطلب (SPEC §59). */
  requested_at: string | null;
  due_at: string | null;
  /** رمزُ سبب التأجيل إن حلّ الموعدُ ولم يقع — والنصُّ في الشاشة */
  deferred_reason: string | null;
  /** **قائمةٌ لا أوّلُ سبب**: من أزال مانعاً ثم صُدم بثانٍ يقرأ الرفضَ مماطلة. */
  blockers: string[];
  rider_balance: string;
  driver_balance: string;
  /** ما أقرّ بضياعه كما كتبه — يُقارَن بالرصيد في اليوم الثلاثين */
  forfeit_amount: string | null;
  currency: string;
  is_driver: boolean;
  /** **خيارُ التحويل يظهر حين يكون مفعّلاً في دولته وحدَه** (قرارُ المالك) */
  transfer_enabled: boolean;
}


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

/** مطارٌ يُختار وجهةً من بلاطة «المطار» (§٦٣-ج/٢) — نقطتُه داخل مضلّعه فيُحسب عليها رسمُه في الخلفية. */
export interface Airport {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

// ═════════════════════════ محادثةُ الرحلة ومكالمتُها (SPEC §٦٦) — مرايا `schemas/trip_chat.py` و`schemas/ride_call.py`
//
// **ولا رقمَ هاتفٍ ولا اسمَ في شيءٍ منها**: الطرفان يقرآن الجانبَ لا الاسم، **واسمُ الكبتن عند الراكب من الرحلة نفسِها**
// (`ride.driver`) كما يراه اليوم — لا من المحادثة. **والنسخةُ نفسُها في تطبيق الكبتن حرفاً**.

/** **جانبُ المرسل أو المتصل** — مرآةُ `RatingRaterType`. */
export type CommsSide = "rider" | "driver";

export interface ChatMessage {
  id: string;
  ride_id: string;
  sender_role: CommsSide;
  /** **منّي؟** — من الخادم، فلا يحسبها التطبيقُ من دوره */
  mine: boolean;
  body: string;
  created_at: string;
  read_at: string | null;
}

/** حالُ مكالمةٍ لأحد طرفَيها (`RideCallOut`) — **و`mine` تقول هل أنا المتصل**. */
export interface RideCall {
  id: string;
  ride_id: string;
  status: "ringing" | "active" | "ended";
  caller_role: CommsSide;
  mine: boolean;
  recording: boolean;
  started_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  end_reason: "completed" | "declined" | "no_answer" | "failed" | "ride_ended" | "cancelled" | null;
}

/** **المحادثةُ لطرفها** (`ChatThreadOut`) — وفتحُها يعلّم رسائلَ الطرف الآخر مقروءة، **فلا يُطلب إلا حين تُفتح**. */
export interface ChatThread {
  ride_id: string;
  /** **يُكتب فيها؟** — في النافذة والمفتاحُ مشتعل */
  open: boolean;
  /** **يُرسم زرُّ الاتصال؟** — بالحكم نفسِه لمفتاح المكالمة */
  can_call: boolean;
  /** ما كان جديداً عند هذا الفتح — وقد علّمه الفتحُ مقروءاً */
  unread: number;
  /** سطرُ المراجعة بحرف التصميم المُقَرّ — من الخادم لا من التطبيق */
  notice: string;
  max_chars: number;
  messages: ChatMessage[];
  /** المكالمةُ الحيّةُ إن وُجدت — يعود إليها تطبيقٌ فُتح من إشعار */
  active_call: RideCall | null;
}

/** أسبابُ البلاغ الأربعةُ المُقَرّة — مرآةُ `RideMessageReportReason`. */
export type ChatReportReason = "abuse" | "harassment" | "fraud" | "other";

export interface ChatReport {
  id: string;
  message_id: string;
  reason: ChatReportReason;
  status: "open" | "handled";
  created_at: string;
}

/** `RTCIceServer` كما يقبله المتصفّح — **ببياناتٍ مؤقّتةٍ من مُرحِّلنا**، وقائمةٌ فارغةٌ في التطوير. */
export interface IceServer {
  urls: string[];
  username: string;
  credential: string;
}

export interface CallStart {
  call_id: string;
  ride_id: string;
  ice_servers: IceServer[];
  /** **مسجَّلة؟** — وإن كانت فلا يُمرَّر عرضي حتى أُقِرّ بالتنبيه */
  recording: boolean;
  ring_timeout_seconds: number;
}

export interface CallAnswer {
  call_id: string;
  ride_id: string;
  ice_servers: IceServer[];
  recording: boolean;
}

/** **مكانٌ يُرسم فوق الخريطة ويتقدّم البحث** (SPEC §٧١-د) — من أماكن المالك أو مطاراتِ السوق المفعَّلة (`source`). */
export interface MapPlaceSpot {
  id: string;
  name_ar: string;
  name_en: string | null;
  category: string;
  lat: number;
  lng: number;
  source: "place" | "facility";
  /** بالمتر من نقطة البحث — في البحث وحدَه. */
  distance_m: number | null;
}

/** **وجهُ فئة الرحلة** كما تنشره `/config` (SPEC §٦٧) — الاسمُ والأيقونةُ والوصفُ والمقاعد بترتيب السوق. */
export interface RideCategoryFace {
  key: VehicleCategory;
  name: string;
  icon: string;
  description: string | null;
  seats: number;
  /** **الاسمُ بالفرنسيّة والإنجليزيّة** (SPEC §٩١-ب/٦) — يكتبهما المشرف؛ وفارغٌ: الاسمُ العربيُّ (أو ترجمةُ التطبيق للمدمجتين). */
  name_fr?: string | null;
  name_en?: string | null;
  /** **وثيقةٌ تشترطها الفئة** (SPEC §٩١-ب/٧، «تاكسي المدينة» ⇐ `taxi_licence`) — يرسم تطبيقُ الكبتن صفَّ رفعها؛ وفارغٌ = لا شيء. */
  required_document?: string | null;
}

// ------------------------------------------------------------ نظامُ الدفع الجديد (SPEC §٧٣-هـ المرحلة ١)

/** **نوعُ طريقة الدفع** — الأربعةُ بأسماء المالك (`PaymentProviderKind` في الخلفية). */
export type PaymentProviderKind = "cash" | "bank_transfer" | "purchase_code" | "phone_number";

/** **الحالاتُ الخمس** (`PaymentRequestStatus`) — ولا انتقالَ غيرُ ما في الخلفية. */
export type PaymentRequestStatus = "pending" | "approved" | "rejected" | "refunded" | "cancelled";

/** **ما تُدفع له الدفعة** (`PaymentRequestPurpose`). */
export type PaymentRequestPurpose = "wallet_topup" | "subscription";

/** **طريقةُ دفعٍ مفعَّلةٌ في سوقي** — إلى أين أدفع، وما يُطلب مني. */
export interface PayMethod {
  id: string;
  kind: PaymentProviderKind;
  name: string;
  account_holder: string | null;
  account_number: string | null;
  bank_name: string | null;
  instructions: string | null;
  has_qr: boolean;
  /** **الإيصالُ ورقمُ التحويل إجباريّان** — والخادمُ يرفض من دونهما */
  requires_receipt: boolean;
  /** **وسيطٌ آليّ** (المرحلة ٣) — يُدفع في صفحته ويُضاف فورَ تأكيده */
  gateway: boolean;
  /** **عقدُه في وضع التجربة** (SPEC §٧٤-ط/٥) — لا يراه إلا حسابُ تجربة، ومالُه «رصيد تجريبي» */
  test_mode?: boolean;
  /** **رسومُ الوسيط على من** (§٧٤-ك/١): `taxo` يدفع ما اختاره، `user` تُضاف فوقه وتُعرض قبل الدفع */
  fee_payer?: "taxo" | "user" | null;
  /** **اسمُ الوسيط كما يراه الدافع** («Chargily») — «ادفع عبر Chargily» لا «صفحة الوسيط» (SPEC §٧٦-ع/٢) */
  gateway_name?: string | null;
  /** **يصل الوسيطَ اسمُ الدافع وهاتفُه** (عميلُ Chargily، SPEC §٧٦-ع/٦) — فيُقال له قبل الدفع */
  shares_payer?: boolean;
  /** **معرّفُ الطريقة** (`baridimob` …) — فتُعرض خطواتُ BaridiMob لطريقتها (SPEC §٨٢-ب/٣) */
  code?: string | null;
  /** **اسمُ صاحب الحساب باللاتينيّة** كما تعرضه بريدُ الجزائر (§٨٢-ب/١) */
  account_holder_latin?: string | null;
  /** **حدّا المبلغ** (§٨٢-ب/٦) — `null` بلا حدّ */
  min_amount?: string | null;
  max_amount?: string | null;
  /** **الوسيطُ متوقّفٌ الآن** (§٨٢-أ/١) — يُقال قبل الضغط */
  down?: boolean;
  /** **الدفعُ بالعملات الرقميّة** (MoonPay Commerce، أمرُ المالك ٢٠٢٦-١١-١٤) — لا بطاقةَ فيه: يدفع من محفظته الرقميّة بسعرٍ بالدولار،
   *  و`crypto_rate` كم دولاراً للدينار. **ولا `charge_currency` له** فلا تقرؤه النسخُ المثبَّتةُ بطاقةً */
  crypto?: boolean;
  crypto_rate?: string | null;
  /** **باقاتُ شحن الراكب الثابتة** من العقد — والخادمُ يردّ غيرَها */
  packages?: string[];
}

export interface PayMethods {
  currency: Currency;
  methods: PayMethod[];
  /** **مبالغُ الشحن عند الوسيط خياراتٌ ثابتة** (§٧٤-ط/٥) — وفارغةٌ «لا خيارات»: يُكتب المبلغ كما كان */
  topup_choices?: string[];
  /** **طرقُ وسيطٍ مخفيّةٌ مؤقّتاً في سوقي** (SPEC §٨٧/١) — لِلافتةٍ تدلّ على البدائل */
  paused?: string[];
}

/** **دفعتي** بحالها وسببِ رفضها أو إلغائها أو ردّها كما كُتب. */
export interface MyPaymentRequest {
  id: string;
  provider_name: string;
  kind: PaymentProviderKind;
  purpose: PaymentRequestPurpose;
  amount: string;
  credited_amount: string | null;
  currency: Currency;
  status: PaymentRequestStatus;
  reference: string | null;
  rejection_reason: string | null;
  cancel_reason: string | null;
  refund_reason: string | null;
  outcome_note: string | null;
  created_at: string;
  /** **دفعةٌ عند وسيطٍ آليّ** (SPEC §٧٦-ع/٢) — معلَّقةً «بانتظار الدفع» و«أكمل الدفع»، ومرجعُها معرّفُ صفحته فلا يُعرض */
  gateway?: boolean;
  gateway_name?: string | null;
  /** **الطريقةُ والخطّة** — «حاول مرّةً أخرى» يعود بهما */
  provider_id?: string | null;
  plan_id?: string | null;
  /** **ما يراه صاحبُها** (SPEC §٨٢-أ/٢): `processing` دُفع ويُعالَج — لا يدفع ثانية · `unconfirmed` لا نعرف بعد — لا يحجب ·
   *  `in_review` تحويلٌ ينتظر المراجعة · وإلا الحالُ نفسُها */
  phase?: string;
  /** **مرجعُ TAXO** (§٨٢-ب/٣) */
  public_ref?: string | null;
  transfer_date?: string | null;
}

/** **ما شحنته بطاقةُ TAXO** (SPEC §٧٣-هـ المرحلة ٢) — رقمُها التسلسليُّ ومبلغُها بعملته. */
export interface TaxoCardRedeemed {
  serial: string;
  amount: string;
  currency: Currency;
  /** **الرصيدُ الجديد** (أمرُ المالك ٢٠٢٦-١١-٢١) — من الدفتر في الخلفية لا من حسابٍ هنا */
  balance_after?: string | null;
}

/** **صفحةُ دفعٍ عند وسيطٍ آليّ** (SPEC §٧٣-هـ المرحلة ٣) — الطلبُ معلَّقٌ حتى يقول الوسيط. */
export interface PaymentCheckout {
  request: MyPaymentRequest;
  checkout_url: string;
  currency?: Currency | null;
  /** **حين يحمل الدافعُ رسومَ الوسيط** (SPEC §٧٤-ك/١): رسمُها والمجموعُ كما قالهما الوسيط — **تُعرض قبل الدفع**؛ و`null` على TAXO */
  fee_amount?: string | null;
  total_amount?: string | null;
}

/** **عرضُ «تعديل الوجهة»** (SPEC §١٠٩-أ) — `fare` ما سيُدفع لو أكّد، و`old_fare` ما كان قبله، كلاهما بتقريب الرحلة نفسِه */
export interface DestinationChange {
  id: string;
  ride_id: string;
  phase: "searching" | "in_ride";
  status: "quoted" | "confirmed" | "declined" | "expired";
  old_address: string | null;
  new_address: string | null;
  new_lat: number;
  new_lng: number;
  old_fare: string;
  fare: string;
  currency: Currency;
  expires_at: string;
  expires_in_seconds: number;
  created_at: string;
  decided_at: string | null;
}

// ------------------------------------------------------------ §١١٤ — نقاطُ الالتزام وحملةُ الإطلاق وعروضُ الركّاب

/** **ما أضافته «عروضي» الجديدة** (أمرُ المالك ١٨/١٢) — قراءةٌ لا شرط */
export interface RiderOfferExtra {
  /** «يُطبَّق على الرحلات التي تزيد أجرتها على 2 دينار» — `null` بلا حدّ */
  min_fare_terms?: string | null;
  state?: "available" | "upcoming" | "used" | "ended";
  starts_at?: string | null;
  /** رمزٌ يُنسخ (رمزُ الصفحة) */
  code?: string | null;
  /** تقدّمُ الراكب — الأختامُ وأوّلُ مشوارين */
  progress?: { done: number; need: number } | null;
}

export interface MyRiderOffers {
  premium: boolean;
  premium_after_rides: number | null;
  completed_rides: number;
  free_cancel_seconds: number | null;
  offers: ({
    kind: string;
    label: string;
    discount_type: string;
    discount_value: string;
    max_discount: string | null;
    /** **لوحةُ العروض** (أمرُ المالك ١٢/١٢) — حقولٌ مضافة */
    key?: string | null;
    subtitle?: string | null;
    rules?: string | null;
    ends_at?: string | null;
    /** «الخصم يُطبَّق عند قبول كابتنٍ مشارك» — لا وعدَ قبل القبول */
    on_accept?: boolean;
    badge?: boolean;
  } & RiderOfferExtra)[];
  /** **القادمُ والمستعملُ والمنتهي** («عروضي»، أمرُ المالك ١٨/١٢) — منفصلةً عن `offers` */
  later?: MyRiderOffers["offers"];
  women_service?: "off" | "soon" | "on";
  women_interest_open?: boolean;
  women_interest_registered?: boolean;
  coupons: {
    id: string;
    shop_name: string;
    shop_area: string | null;
    title: string;
    details: string | null;
    coupon_code: string | null;
    valid_until: string | null;
  }[];
}

/** مدينةٌ من قائمة الدولة (§١٢٤) — يديرها المشرف */
export interface CatalogCity {
  id: string;
  governorate: string;
  name_ar: string;
  name_en: string | null;
}

/** **المظهرُ الموسميّ في `/config`** (٢٠٢٦-١٢-١٠) — مرآةُ `SeasonalOut` في الخلفية؛ واجهةٌ مسمّاةٌ لا كائنٌ في السطر: `check:config` يقرأ كلَّ
 *  `اسم?: { … }` بعد `providers:` مزوّداً */
export interface SeasonalConfig {
  snow?: import("@/taxo2/splash/snow").SnowState;
}

/** **ما يقوله التطبيقُ عن خصم المشوار** (لوحةُ العروض، البند ٤) — `GET /rider-offers/ride/{id}` */
export interface RideOfferNote {
  title: string;
  estimate: string;
  confirmed: boolean;
  pending_until_accept: boolean;
  /** **التقديرُ بلا خصم العرض** ما دام معلَّقاً — يُعرض مكانَ التقدير بعد الخصم (لا وعدَ قبل القبول) */
  fare_without?: string | null;
}

// ------------------------------------------------------------ نقاطُ الهدايا ومتجرُ الهدايا (أمرُ المالك ١٦/١٢ السادس)

export interface GiftStanding {
  enabled: boolean;
  available: number;
  pending: number;
  frozen: boolean;
  rider_points_per_ride: number;
  captain_points_per_ride: number;
  referral_points: number;
  package_points: number;
  hold_days: number;
  inactivity_months: number;
  /** **نقاطُ فتح الحساب** بعد أوّل رحلةٍ مدفوعة، وهل كُسبت (خادمٌ أقدمُ لا يرسلهما) */
  welcome_points?: number;
  welcome_earned?: boolean;
  expires_at: string | null;
  expiring_points: number;
  next_gift: string | null;
  next_gift_points: number | null;
  friends: { name: string; state: "waiting" | "rewarded" }[];
  commitment_points: number | null;
}
/** **سطرٌ من «سجلّ النقاط»** — `points` سالبةٌ للصرف، و`pending` كسبٌ لم تنقضِ أيّامُ حجزه */
export interface GiftHistoryRow {
  id: string;
  kind: string;
  points: number;
  created_at: string;
  available_at: string;
  pending: boolean;
}
export interface GiftItem {
  id: string;
  /** `sub_card` لا تصل إلى الراكب (للكبتن وحدَه) — والنوعُ مرآةُ العقد */
  kind: "item" | "taxo_card" | "sub_card";
  name: string;
  description: string | null;
  images: string[];
  points: number | null;
  card_amount: string | null;
  left: number;
  state: "available" | "soon" | "sold_out" | "not_eligible";
  /** **بكميّةٍ حدّدتها الإدارة** — «بقي N» و«نفدت» (٢٠/١٢) */
  limited?: boolean;
  reason: string | null;
}
export interface GiftStore {
  enabled: boolean;
  available: number;
  currency: string;
  categories: { id: string; name: string; soon: boolean; products: GiftItem[] }[];
}
export interface GiftOrderRow {
  id: string;
  product_name: string;
  product_kind: "item" | "taxo_card" | "sub_card";
  points: number;
  status: "preparing" | "ready" | "collected" | "delivered" | "cancelled";
  created_at: string;
  status_changed_at: string | null;
  card_amount: string | null;
  card_usable: boolean;
  card_serial: string | null;
}
export interface GiftCardCode {
  code: string;
  serial: string;
  amount: string;
  currency: string;
}
export type GiftRole = "rider" | "captain";
