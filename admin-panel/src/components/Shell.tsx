/** إطارُ اللوحة (A00، TAXO 2.0) — **عمودٌ جانبيٌّ عائمٌ بخمس مجموعات، وترويسةٌ فيها البحثُ العامّ ومبدّلُ السوق وحسابُ المشرف**.
 *
 * **والمنطقُ كما كان حرفاً** — المجموعاتُ ومساراتُها، و`adminOnly`، ومبدّلُ السوق، والمظهرُ، والخروجُ، وسطرُ التحقّق الثنائيّ —
 * **والتغييرُ في الشكل وحدَه** (`design/t2-new/admin/A00-frame.dc.html`): كانت المجموعاتُ قوائمَ منسدلةً في رأسٍ من صفّين، **فصارت
 * عموداً يُقرأ كلُّه بنظرة**، والنشطُ حبّةٌ بلون «التبويب النشط» في الهوية (`--t2-tab-on`: الجمرُ على الإسفلت والحبرُ على الحجر) —
 * **شريطُ TaxoTabs نفسُه قائماً**.
 *
 * **وتحت ١٠٢٤ بكسلاً** يصير العمودُ درجاً يُفتح بزرّ القائمة، **ويحمل في أسفله الحسابَ والمظهرَ والخروج** — فالترويسةُ على الهاتف
 * سطرٌ واحدٌ لا يُسحق فيه زرّ (AM02).
 *
 * **وآليةُ «قريباً» باقيةٌ عمداً** (`to` غائبةً تعني «لم تُبنَ بعد»): قائمةٌ تنقر فيها فلا يقع شيءٌ أسوأُ من قائمةٍ تقول «قريباً».
 *
 * **ومبدّلُ الدولة يعيش هنا** لأنه يضيّق ما تعرضه كلُّ شاشة — وهو حالةُ عرضٍ لا إعدادُ حساب، فمكانه `sessionStorage` لا الخلفية.
 *
 * **والدورُ يرسم ولا يحرس**: `support` لا يرى ما ليس له، والحمايةُ في الخلفية على كلِّ مسار (القسم 13/8) — إخفاءُ زرٍّ ليس منعاً.
 */

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";

import { getMyTotp } from "@/api/endpoints";
import { AlertBell } from "@/components/AlertBell";
import { GlobalSearch } from "@/components/GlobalSearch";
import { ACTIVITY_ALERTS } from "@/lib/alerts";
import { useCountries } from "@/lib/countries";
import { useCountry } from "@/lib/country";
import { TRIP_CHATS_READ, useMyPermissions } from "@/lib/permissions";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";
import { Icon, Wordmark } from "@/taxo2";

/** **صلاحيةُ «الملخّصات المالية»** (SPEC §٦٥-د/٧) — **لا يملكها أحدٌ افتراضاً ولا المشرفُ الكامل**، فبندُها يُرسم لمن مُنحها بالاسم وحدَه
 *  (`useMyPermissions` — بندٌ لا يُرسم قبل الجواب ولا يظهر ثمّ يختفي). **والدورُ لا يقولها**: `adminOnly` يرسم البندَ لكلِّ `admin`، وأكثرُهم يُردّ عنها. */
const FINANCE_SUMMARY = "finance.summary";
/** قناةُ فيسبوك (SPEC §٩٤/٢) — صلاحيّةٌ حسّاسةٌ تُعطى بالاسم */
const FACEBOOK_MANAGE = "facebook.manage";
/** «الإحصاءات» — زياراتُ الموقع وتحميلاتُه وPlay، صلاحيّةٌ حسّاسةٌ تُعطى بالاسم */
const STATS_VIEW = "stats.view";

/** المجموعاتُ كما في `DESIGN.md` §3.1 — و`to` غائبةً تعني «لم تُبنَ بعد». **والأيقونةُ من الهوية** (Material Symbols Rounded). */
const GROUPS: {
  label: string;
  /** **و`permission` لما لا يأتي بالدور**: صلاحيةٌ تُمنح بالاسم (§٦٦) — لا تُرسم لمن لا يملكها، والخادمُ يحرسها */
  /** **و`roles` لبندٍ يملكه دورٌ بعينه** (المالكُ والمراجع، §٨٢-ب)، **و`reviewer` لما يراه مراجعُ التحويلات** — وهو وحدَه ما يرى */
  items: {
    label: string;
    icon: string;
    to?: string;
    adminOnly?: boolean;
    permission?: string;
    roles?: string[];
    reviewer?: boolean;
    /** **ما يراه بائعُ البطاقات** (§١٠٠-ب/٥) — وهو وحدَه ما يرى */
    seller?: boolean;
  }[];
}[] = [
  {
    label: "الرئيسية والعمليات",
    items: [
      { label: "نظرة عامة", icon: "space_dashboard", to: "/overview" },
      // **الميزاتُ الجديدة** (البند ٢٠، ٢٠٢٦-١١-١٠) — العشرون في مكانٍ واحد: ما تفعله، وأين إعدادُها، وما ينتظر مبالغَ المالك
      { label: "الميزات الجديدة", icon: "info", to: "/new-features" },
      { label: "الخريطة الحيّة", icon: "map", to: "/live-map", adminOnly: true },
      // **خريطةُ الكباتن والطلب** (البند ١٣) — أعدادٌ مجمَّعةٌ وتصديرٌ مدقَّق
      { label: "خريطة الكباتن والطلب", icon: "local_fire_department", to: "/captains-map", adminOnly: true },
      { label: "سجل الرحلات", icon: "route", to: "/rides" },
      // **ملاحظاتُ «أرسل ملاحظة»** (SPEC §٧٦/٤) — للطاقم كلِّه كالأعطال: الدعمُ يقرأ ما يكتبه الناس
      // **الطوارئ** (البند ٧، ٢٠٢٦-١١-١٠) — للطاقم كلِّه: من يرى الحالةَ أوّلاً يتّصل
      { label: "الطوارئ", icon: "warning", to: "/emergencies" },
      // **دقّةُ وقت الوصول** (البند ١٢، ٢٠٢٦-١١-١٠) — المتوقَّعُ مقابل الفعليّ، بلا بياناتٍ شخصيّة
      { label: "دقّة وقت الوصول", icon: "insights", to: "/eta-accuracy" },
      // **إشعاراتُ النشاط** (SPEC §٨١) — للمالك ومن مُنحها بالاسم
      { label: "الإشعارات", icon: "notifications", to: "/alerts", permission: ACTIVITY_ALERTS },
      { label: "إعداد الإشعارات", icon: "tune", to: "/alerts/settings", permission: ACTIVITY_ALERTS },
      { label: "معاينة الإشعارات", icon: "visibility", to: "/alerts/preview", permission: ACTIVITY_ALERTS },
    ],
  },
  {
    label: "الكباتن",
    items: [
      { label: "السائقون والوثائق", icon: "badge", to: "/drivers" },
      // **«مراجعة الكباتن»** (أمرُ ٢٠٢٦-١٢-٠٧، البند ٧) — قائمةُ من ينتظر، وصفحةٌ كاملةٌ لكلِّ كابتنٍ بالتالي والسابق
      { label: "مراجعة الكباتن", icon: "fact_check", to: "/drivers/review" },
      { label: "حسابٌ جديد", icon: "person_add", to: "/accounts/new" },
      // **متطلّباتُ الوثائق** (البند ٨) — مطلوبةٌ أو اختياريّةٌ لكلِّ دولةٍ وفئة؛ والكتابةُ يحرسها الخادم (`SettingsWriter`)
      { label: "متطلّبات الوثائق", icon: "rule", to: "/document-requirements" },
      { label: "المدن وقائمة السيارات", icon: "location_city", to: "/catalog" },
      { label: "بلاغات الصور", icon: "hide_image", to: "/photo-reports", adminOnly: true },
    ],
  },
  {
    label: "الركّاب والدعم",
    items: [
      { label: "الركّاب", icon: "group", to: "/riders" },
      { label: "النزاعات والدعم", icon: "gavel", to: "/disputes" },
      // **الطلباتُ والشكاوى** (البندان ٨ و٩) — محادثاتُ الدعم والمفقوداتُ والشكاوى؛ للطاقم كلِّه
      { label: "الطلبات والشكاوى", icon: "support_agent", to: "/support" },
      { label: "ملاحظات المستخدمين", icon: "rate_review", to: "/feedback" },
      // **الرسائلُ المبلَّغُ عنها** (A30، §٦٦-ب/١٣) — جوارَ بلاغات الصور: كلاهما بلاغٌ ينتظر قراراً. **وبصلاحيتها لا بالدور**:
      // `trip_chats.read` لا يملكها أحدٌ افتراضاً ولا المشرفُ الكامل، **وفتحُ القائمة نفسُه يُدقَّق** (فيها نصوصُ محادثات)
      { label: "غرف المحادثة", icon: "sms", to: "/chat-rooms", permission: TRIP_CHATS_READ },
      { label: "الرسائل المبلَّغ عنها", icon: "flag", to: "/chat-reports", permission: TRIP_CHATS_READ },
    ],
  },
  {
    label: "التواصل والنمو",
    items: [
      // **المدنُ وقائمةُ السيارات** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٢) — ما يختاره الكابتنُ في التسجيل؛ والكتابةُ يحرسها الخادم (`SettingsWriter`)
      // **حسابٌ من اللوحة بكلمةٍ مؤقّتة** (البند ٩) — والكتابةُ يحرسها الخادم (`USERS_MANAGE`)
      // **«الجمهور»** (البند ١١) — مرشِّحاتٌ وإشعارٌ جماعيّ؛ والإرسالُ يحرسه الخادم (`USERS_MANAGE`)
      { label: "الجمهور والإشعارات", icon: "campaign", to: "/audience" },
      { label: "الإشعارات الجماعية", icon: "campaign", to: "/campaigns", adminOnly: true },
      { label: "فيسبوك", icon: "campaign", to: "/facebook", permission: FACEBOOK_MANAGE },
    ],
  },
  {
    label: "المالية",
    items: [
      { label: "المحافظ والسحب", icon: "account_balance_wallet", to: "/finance" },
      // **نظامُ الدفع الجديد** (SPEC §٧٣-هـ) — طلباتُ الدفع بإيصالاتها وطرقُ الدفع لكلِّ دولة. **وبلا `adminOnly`**: القراءةُ لطاقم
      // اللوحة، والاعتمادُ يحرسه الخادم (`finance.manage`) وتحريرُ الطرق (`settings.write`)
      { label: "نظام الدفع", icon: "account_balance", to: "/payment-system" },
      // **الدفعُ بالبطاقة المصرفية** (NOWPayments، ٢٠٢٦-١١-١١) — مفتاحُ الأردن والحدودُ والدفعات؛ القراءةُ للطاقم والكتابةُ يحرسها الخادم
      { label: "الدفع بالبطاقة المصرفية", icon: "credit_card", to: "/card-pay" },
      // **الدفعُ بالبطاقة عبر Whop** (٢٠٢٦-١١-١٣) — مفاتيحُ الأردن الثلاثة والحدودُ والدفعات
      { label: "الدفع بالبطاقة عبر Whop", icon: "payments", to: "/whop-pay" },
      // **حمايةُ الدفع** (SPEC §٨٧) — صحّةُ الطرق والمطابقةُ اليوميّة ودفترُ SofizPay؛ القراءةُ لطاقم اللوحة والأفعالُ للمالك يحرسها الخادم
      { label: "حماية الدفع", icon: "verified_user", to: "/payment-protection" },
      // **تحويلاتُ BaridiMob بمراجعة** (SPEC §٨٢-ب) — للمالك ومراجعه
      {
        label: "تحويلات BaridiMob",
        icon: "receipt_long",
        to: "/transfers",
        roles: ["owner", "payment_reviewer"],
        reviewer: true,
      },
      // **بطاقاتُ TAXO** (SPEC §٧٣-هـ المرحلة ٢) — جوارَ نظام الدفع: البطاقةُ طريقةٌ فيه («رمز شراء»)
      { label: "بطاقات TAXO", icon: "confirmation_number", to: "/taxo-cards" },
      // **«التحويل بين الدول»** (أمرُ المالك ٢٠٢٦-١١-٢٢) — أسعارُ الصرف والرسومُ والحدود؛ والمفتاحُ في «الإعدادات»
      { label: "التحويل بين الدول", icon: "public", to: "/cross-transfer" },
      // **صفحةُ بائع البطاقات** (SPEC §١٠٠-ب/٥) — له وحدَه
      { label: "بيع البطاقات", icon: "point_of_sale", to: "/sell", roles: ["card_seller"], seller: true },
      // **«دفعات البطاقات»** (أمرُ المالك ٢٠٢٦-١١-١٣) — الدفعاتُ بعدِّها وبطاقاتُ كلِّ دفعةٍ بلا رمز
      { label: "دفعات البطاقات", icon: "receipt_long", to: "/card-batches" },
      // **الملخّصاتُ المالية** (A37–A39، SPEC §٦٥-د) — أوّلَ ما تحت المحافظ: مجاميعُ المال كلِّه قبل صفوفه. **ولمن مُنحها وحدَه**
      // **الماليةُ بمستويين** (SPEC §٧٤-أ/٩) — العامّةُ كلُّ الدول متجاورةً كلٌّ بعملته، ومالية الدولة هي الملخّصاتُ نفسُها بدولة المبدّل
      { label: "المالية العامة", icon: "account_balance", to: "/finance/overview", permission: FINANCE_SUMMARY },
      { label: "مالية الدولة", icon: "receipt_long", to: "/finance/summary", permission: FINANCE_SUMMARY },
      { label: "الدفعات", icon: "payments", to: "/payments" },
      // **المدفوعاتُ غيرُ المؤكَّدة** (A10، `design/PAYMENTS-UNCONFIRMED.md` §٥) — جوارَ «الدفعات»: صفوفُها هي هي، وهذه ما ينتظر
      // أحداً منها. **وبلا `adminOnly`**: القراءةُ لـ`support` والأفعالُ يحرسها الخادم (`DisputeResolver`) كالنزاعات
      { label: "المدفوعات غير المؤكدة", icon: "request_quote", to: "/payments/unconfirmed" },
      { label: "الاشتراكات والباقات", icon: "card_membership", to: "/subscriptions" },
      // **«السفراء والمميّزون»** (SPEC §١١١-د/٤) — جوارَ الاشتراكات: الدائمُ و«عدد أيام»، بحثاً ونزعاً بسبب
      { label: "السفراء والمميّزون", icon: "workspace_premium", to: "/subscriptions/gifts" },
      { label: "عروض الاشتراكات", icon: "redeem", to: "/offers", adminOnly: true },
    ],
  },
  {
    label: "التسعير والرحلات",
    items: [
      { label: "التسعيرة", icon: "sell", to: "/pricing" },
      // **«مناطق التسعير»** (SPEC §٧٤-أ/٥) — جوارَ «التسعيرة»: السعرُ الموحَّدُ هناك، والولاياتُ الوعرةُ ونسبتُها هنا. وتتبع مبدّلَ الدولة
      { label: "مناطق التسعير", icon: "map", to: "/pricing-zones" },
      // **فئاتُ الرحلة** (A40، SPEC §٦٧) — جوارَ «التسعيرة»: أسعارُ الفئة هناك، والفئةُ وشروطُها ومن يأخذها هنا
      { label: "فئات الرحلة", icon: "directions_car", to: "/ride-categories" },
      // **تقريبُ الأسعار وعرضُها جوارَ الإعدادات** (أمرُ المالك ٢٠٢٦-١١-١٩) — يتبع مبدّلَ الدولة، والكتابةُ يحرسها الخادم (`SettingsWriter`)
      { label: "تقريب الأسعار وعرضها", icon: "request_quote", to: "/fare-rounding" },
      // **مساراتُ بين المدن جوارَ المرافق** (§٦٣-ج/٧): مفتاحُها ومهلتُها في الإعدادات، والمساراتُ وسعراها هنا — **وتتبع مبدّلَ
      // الدولة**. وبلا `adminOnly` كأختها: القراءةُ لطاقم اللوحة، والكتابةُ يحرسها الخادم (`SettingsWriter`)
      { label: "مسارات بين المدن", icon: "alt_route", to: "/intercity" },
      // **تحت «المالية» لا «النظام»**: المركبةُ منتَجٌ له سعرٌ وكميّةٌ وإيراد،
      // ومن يبحث عن «كم بعنا منها» يبحث حيث تُقرأ الأرقام
      { label: "مركبات المتجر", icon: "directions_car", to: "/vehicle-skins", adminOnly: true },
      { label: "مشتريات المركبات", icon: "shopping_bag", to: "/vehicle-skins/purchases", adminOnly: true },
    ],
  },
  {
    label: "التقارير",
    items: [
      { label: "التقارير والإحصاءات", icon: "bar_chart", to: "/reports" },
      { label: "الإحصاءات", icon: "insights", to: "/stats", permission: STATS_VIEW },
    ],
  },
  {
    label: "النظام",
    items: [
      // **«الدول»** (SPEC §٧٤-أ/٢–٣) — أوّلَ «النظام»: فتحُ الأسواق وإغلاقُها والحدود. **وبلا `adminOnly`**: القراءةُ لطاقم اللوحة،
      // والأفعالُ `markets.manage` يحرسها الخادم — «بصلاحية المالك»
      { label: "الدول", icon: "public", to: "/markets" },
      { label: "المستخدمون والصلاحيات", icon: "manage_accounts", to: "/users" },
      { label: "سجل التدقيق", icon: "fact_check", to: "/audit" },
      // **الأعطالُ جوارَ التدقيق**: كلاهما «ما جرى» لا «ما يُضبَط»
      { label: "الأعطال", icon: "bug_report", to: "/errors", adminOnly: true },
      { label: "الإعدادات", icon: "settings", to: "/settings" },
      // **المرافقُ الحيويّة جوارَ الإعدادات** (§٦٣-ج/٢): مفتاحُ «المطار» هناك ومناطقُه ورسمُه هنا — **وكلاهما يتبع مبدّلَ
      // الدولة**. وبلا `adminOnly` كالإعدادات: القراءةُ لطاقم اللوحة، والكتابةُ يحرسها الخادم (`SettingsWriter`)
      // **وصارت «الأماكن»** (§٧١-د/١٤): أماكنُ المالك على الخرائط، **والمطاراتُ برسومها صفحتُها كما هي** يقود إليها رابطٌ في رأسها
      { label: "الأماكن", icon: "local_airport", to: "/places" },
      // **مراجعةُ الخريطة** (أمرُ المالك ١٨/١١ السابع): اقتراحاتُ الركّاب وبلاغاتُ الكباتن — بلا `adminOnly` كأختها، والكتابةُ يحرسها الخادم
      { label: "مراجعة الخريطة", icon: "rate_review", to: "/map-review" },
      // **أماكنُ بلا اسمٍ عربيّ** (أمرُ المالك ٢٠/١١، SPEC §١٠٩-ب) — من بناء الخريطة، والمشرفُ يكتب الاسم؛ والكتابةُ يحرسها الخادم
      { label: "أماكن بلا اسم عربي", icon: "translate", to: "/map-names" },
      // بلا `adminOnly`: بطاقةُ «عاملي» لكل من يدخل اللوحة، وبطاقةُ السياسة
      // وحدها للـ`admin` — والشاشةُ تُخفيها بنفسها (SPEC §14.1)
      { label: "الأمان", icon: "shield", to: "/security" },
      // عالميٌّ لا يتبع مبدّلَ الدولة — الرقمُ والعقدُ عالميان
      { label: "قنوات رمز التحقّق", icon: "sms", to: "/otp-channels", adminOnly: true },
      { label: "قوالب رسائل الرمز", icon: "sms", to: "/otp-templates", adminOnly: true },
      { label: "عقود مزوّدي API", icon: "hub", to: "/providers", adminOnly: true },
      // **إصداراتُ التطبيقات** (البند ٨): إعدادُ منصّةٍ يقرّر من يفتح
      // التطبيق — لا إدارةَ أسطول، ولا يتبع مبدّلَ الدولة
      { label: "إصدارات التطبيقات", icon: "system_update", to: "/releases", adminOnly: true },
      // **السياساتُ والشروط** (البند ١٠): نصٌّ قانونيٌّ في القاعدة لا في
      // الحزمة — وتعديلُه لا يكون نشراً
      { label: "السياسات والشروط", icon: "policy", to: "/policies", adminOnly: true },
      // **الموقع** (البند ٤٩): ما يعرضه `taxo.tajora.ly` — نصوصٌ وروابطُ
      // ومفتاحُ التوزيع. **إعدادُ منصّةٍ لا إدارةُ أسطول**، ولا يتبع مبدّلَ الدولة
      { label: "الموقع", icon: "public", to: "/site", adminOnly: true },
    ],
  },
];

const ROLE_LABEL: Record<string, string> = {
  owner: "المالك · كلُّ الصلاحيات",
  admin: "مشرف",
  support: "دعم فني",
  payment_reviewer: "مراجع تحويلات BaridiMob",
  card_seller: "بائع بطاقات TAXO",
};

/** **سطرٌ دائمٌ لمشرفٍ بلا عاملٍ ثانٍ** (شرطُ المالك 2026-08-21).
 *
 * **ولماذا سطرٌ لا نافذة**: النافذةُ تُغلق فتُنسى، وتُغلق أسرعَ كلَّما تكرّرت —
 * فتصير التكرارُ نفسُه هو ما يعلّم تجاهلَها. والسطرُ لا يُغلق: يبقى ما بقي
 * السبب، **ويختفي وحدَه لحظةَ تأكيد العامل** — فزوالُه خبرٌ لا زرّ.
 *
 * **ولا يُعرض لغير `admin`**: `support` تسجيلُه اختياريٌّ اليوم
 * (`security_settings.totp_required_for`)، وتذكيرُ من لا يُلزَم ضجيجٌ يُطفأ.
 *
 * **ولا يُعرض على حساب الطوارئ**: هو مُعفىً بقرارٍ مكتوب، فتذكيرُه يدعوه إلى
 * ما يُبطل وجودَه. والخلفيةُ هي التي تقرّر — `required` تصل من `/auth/me/totp`
 * محسوبةً هناك، ولا تُحسب هنا ثانيةً: قاعدةٌ في مكانين تفترق.
 *
 * **والصمتُ عند فشل النداء مقصود**: الإطارُ يُرسم فوق كلِّ شاشة، وشريطُ خطأٍ
 * لأن نداءً تعثّر يزاحم عملاً حقيقياً بخبرٍ لا يفيد.
 */
function FactorReminder() {
  const { isAdmin } = useSession();
  const [due, setDue] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    getMyTotp()
      .then((status) => {
        if (alive) setDue(!status.confirmed);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isAdmin]);

  if (!due) return null;
  return (
    <div className="ad-reminder" role="status">
      <Icon name="shield" fill className="ad-reminder-icon" />
      <span className="ad-reminder-text">
        حسابك بلا تحقّقٍ بخطوتين — كلمةُ المرور وحدَها تفتح لوحةً تُدير مالَ
        الكباتن والركّاب.
      </span>
      <NavLink to="/security" className="ad-reminder-link">
        فعّله الآن
      </NavLink>
    </div>
  );
}

/** مبدّلُ السوق — **الأسواقُ من الخلفية لا من قائمةٍ مكتوبة** (SPEC §24).
 *
 * اللوحةُ ترى المخفيَّ كما ترى الظاهر، وعليه نقطةٌ تقول إنه مطفأٌ في التطبيقات — من يُجهّز سوقاً يحتاج أن يعرف أنه لم يُفتح
 * بعد. **والاختيارُ يُقرأ من سمةٍ لا من لون** (قرارُ المالك 2026-08-28): `radiogroup`/`radio` لا `switch` — **هذا اختيارٌ واحدٌ
 * من اثنين لا حالُ تشغيل**.
 */
function CountrySwitch() {
  const { country, setCountry } = useCountry();
  const { rows } = useCountries();
  // **قبل وصول الجواب تُرسم الدولةُ المعروضةُ وحدها** — لا قائمةٌ محفوظة
  // تومض ثم تُصحَّح، ولا شريطٌ فارغٌ يقفز عند وصولها
  const countries = rows ?? [
    { country_code: country, name: country, visible: true },
  ];
  return (
    <div role="radiogroup" aria-label="السوق" className="ad-seg ad-country">
      {countries.map((row) => (
        <button
          key={row.country_code}
          type="button"
          role="radio"
          aria-checked={country === row.country_code}
          onClick={() => setCountry(row.country_code)}
          title={row.visible ? undefined : "مخفيّة في التطبيقات"}
          className={country === row.country_code ? "ad-seg-opt on" : "ad-seg-opt"}
        >
          {!row.visible && (
            <span aria-label="مخفيّة في التطبيقات" className="ad-seg-dot" />
          )}
          {row.name}
        </button>
      ))}
    </div>
  );
}

export function Shell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, isAdmin, signOut } = useSession();
  const held = useMyPermissions();
  const { dark, toggle } = useTheme();
  // **درجُ القائمة على الهاتف** — يُغلق بالتنقّل، وبالنقر خارجه، وبـEsc
  const [menu, setMenu] = useState(false);
  const nav = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMenu(false);
  }, [pathname]);

  // **النشطُ في مرمى العين**: كلُّ شاشةٍ ترسم إطارَها فيُبنى العمودُ من جديد — وعمودٌ أطولُ من الشاشة (٢٦ قسماً للمالك)
  // كان سيعود إلى أوّله فيخفي «الموقع» تحت الطيّ وهو المفتوح. **يُمرَّر العمودُ وحدَه لا الصفحة** — عند كلِّ رسمٍ له،
  // **وعند فتح الدرج على الهاتف** (مغلقاً لا يُرسم فلا ارتفاعَ يُقاس)
  useEffect(() => {
    const list = nav.current;
    const item = list?.querySelector<HTMLElement>(".ad-nav-item.on");
    if (!list || !item || list.clientHeight === 0) return;
    if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = item.offsetTop - list.clientHeight / 2;
    }
  }, [pathname, menu]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  // **مراجعُ التحويلات وحدَه** (SPEC §٨٢-ب/٥): بندٌ واحدٌ في القائمة، ولا بحثَ ولا مبدّلَ سوقٍ ولا جرس — كلُّها أبوابٌ مغلقةٌ له في الخادم
  const reviewerOnly = Boolean(user?.roles?.includes("payment_reviewer") && !user?.roles?.includes("admin"));
  // **وبائعُ البطاقات مثلُه** (SPEC §١٠٠-ب/٥): صفحةُ البيع وحدَها
  const sellerOnly = Boolean(user?.roles?.includes("card_seller") && !user?.roles?.includes("admin"));
  const initial = (user?.name ?? "").trim().slice(0, 1);
  // **المالكُ يحمل `admin` معه** — فيُقرأ دورُه من `roles` (SPEC §٧٦-ك/١)
  const shown = user?.roles?.includes("owner") ? "owner" : user?.role;
  const role = ROLE_LABEL[shown ?? ""] ?? shown;
  const leave = () => void signOut().then(() => navigate("/login"));
  const themeLabel = "تبديل المظهر";
  const themeIcon = dark ? "light_mode" : "dark_mode";

  return (
    <div className="ad-app">
      <aside
        id="ad-side"
        className={menu ? "ad-side open" : "ad-side"}
        aria-label="أقسام اللوحة"
      >
        <div className="ad-side-brand">
          <Wordmark size={24} />
          <span className="ad-side-tag">لوحة التحكم</span>
          <button
            type="button"
            className="ad-round ad-side-close"
            onClick={() => setMenu(false)}
            aria-label="إغلاق القائمة"
          >
            <Icon name="close" />
          </button>
        </div>

        <nav ref={nav} className="ad-nav scr">
          {GROUPS.map((group) => {
            const items = group.items.filter(
              (item) =>
                (reviewerOnly ? item.reviewer === true : sellerOnly ? item.seller === true : true) &&
                (!item.roles || item.roles.some((role) => user?.roles?.includes(role as never))) &&
                (!item.adminOnly || isAdmin) &&
                (!item.permission || held?.has(item.permission) === true),
            );
            if (items.length === 0) return null;
            return (
              <div key={group.label} className="ad-nav-group">
                <p className="ad-nav-label">{group.label}</p>
                {items.map((item) =>
                  item.to ? (
                    <NavLink
                      key={item.label}
                      to={item.to}
                      // `end` — «مركبات المتجر» لا تبقى نشطةً تحت «مشتريات المركبات»
                      end
                      className={({ isActive }) =>
                        isActive ? "ad-nav-item on" : "ad-nav-item"
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon name={item.icon} fill={isActive} />
                          <span>{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  ) : (
                    <span key={item.label} className="ad-nav-item soon">
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                      <span className="ad-nav-soon">قريباً</span>
                    </span>
                  ),
                )}
              </div>
            );
          })}
        </nav>

        {/* **على الهاتف وحدَه**: الحسابُ والمظهرُ والخروجُ في أسفل الدرج — والترويسةُ تحملها على الحاسوب */}
        <div className="ad-side-foot">
          <div className="ad-account flat">
            <span className="ad-avatar">{initial}</span>
            <span className="ad-account-text">
              <span className="ad-account-name">{user?.name}</span>
              <span className="ad-account-role">{role}</span>
            </span>
          </div>
          <div className="ad-side-actions">
            <button type="button" className="ad-btn ad-btn-secondary ad-btn-md" onClick={toggle} aria-label={themeLabel}>
              <Icon name={themeIcon} />
              المظهر
            </button>
            {/* **«غيّر كلمة مروري» لكلِّ مشرف** (SPEC §٧٦-م/٢) — لا لمن يملك «الأمان» وحدَه */}
            <button
              type="button"
              className="ad-btn ad-btn-secondary ad-btn-md"
              onClick={() => navigate("/account/password")}
            >
              <Icon name="lock" />
              كلمة المرور
            </button>
            <button type="button" className="ad-btn ad-btn-secondary ad-btn-md" onClick={leave}>
              <Icon name="logout" />
              خروج
            </button>
          </div>
        </div>
      </aside>

      {menu ? (
        <div className="ad-scrim" onClick={() => setMenu(false)} aria-hidden="true" />
      ) : null}

      <div className="ad-main">
        {/* `safe-top` — **قصاصةُ أعلى الشاشة**: الترويسةُ لاصقة، **وبلا الحشوة يقع سطرُها الأوّل تحت الحزّ** */}
        <header className="ad-head safe-top">
          <button
            type="button"
            className="ad-round ad-menu"
            onClick={() => setMenu(true)}
            aria-label="القائمة"
            aria-expanded={menu}
            aria-controls="ad-side"
          >
            <Icon name="menu" />
          </button>
          <span className="ad-head-mark">
            <Wordmark size={21} />
          </span>

          {/* **البحثُ العامُّ أوّلَ الترويسة** (§39٫١٢٫٤): أداةُ عملٍ لا زرُّ حساب، **ومكانُه حيث تقع العينُ أوّلاً** */}
          {reviewerOnly || sellerOnly ? null : <GlobalSearch />}
          {reviewerOnly || sellerOnly ? null : <CountrySwitch />}

          <span className="ad-head-gap" />

          {/* **جرسُ المالك** (SPEC §٨١) — على الهاتف والحاسوب معاً، ولمن يملك الصلاحيةَ وحدَه */}
          <AlertBell />
          {/* **الاسمُ والدورُ خبرٌ لا زرّ** — والزرّان بجانبه ٤٤ لا يُسحقان */}
          <button type="button" onClick={toggle} aria-label={themeLabel} className="ad-round ad-desk">
            <Icon name={themeIcon} />
          </button>
          <div className="ad-account ad-desk">
            <span className="ad-avatar">{initial}</span>
            <span className="ad-account-text">
              <span className="ad-account-name">{user?.name}</span>
              <span className="ad-account-role">{role}</span>
            </span>
          </div>
          <button type="button" onClick={leave} aria-label="خروج" className="ad-round ad-desk">
            <Icon name="logout" />
          </button>
        </header>

        <FactorReminder />

        <main className="ad-page safe-bottom">
          <div className="ad-page-head">
            <div className="ad-page-titles">
              <h1 className="ad-page-title">{title}</h1>
              {subtitle ? <p className="ad-page-sub">{subtitle}</p> : null}
            </div>
            {actions ? <div className="ad-page-actions">{actions}</div> : null}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
