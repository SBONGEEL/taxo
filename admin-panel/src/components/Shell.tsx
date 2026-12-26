/** إطارُ اللوحة (A00، TAXO 2.0) — **عمودٌ جانبيٌّ عائمٌ بتسعة أقسامٍ تُطوى وبحثٍ فيها، ومسارُ تنقّلٍ فوق كلِّ عنوان، وترويسةٌ فيها البحثُ العامّ ومبدّلُ السوق وحسابُ المشرف**.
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

import type { DeliveryAttention } from "@/api/delivery-types";
import { getMyTotp } from "@/api/endpoints";
import { AlertBell } from "@/components/AlertBell";
import { Topics } from "@/components/Topics";
import { AppNotices } from "@/components/AppNotices";
import { GlobalSearch } from "@/components/GlobalSearch";
import { ACTIVITY_ALERTS } from "@/lib/alerts";
import { useCountries } from "@/lib/countries";
import { useCountryConfig } from "@/lib/config";
import { useCountry } from "@/lib/country";
import { useDeliveryAttention } from "@/lib/delivery-attention";
import { barOf } from "@/lib/nav-bar";
import type { NavDest } from "@/lib/nav-bar";
import { LIVE_MAP_VIEW, SECURITY_MANAGE, TRIP_CHATS_READ, useActsAsOwner, useMyPermissions } from "@/lib/permissions";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";
import { useBackLayer } from "@/lib/back-layers";
import { Icon, Wordmark } from "@/taxo2";
import { FloatBar } from "@/taxo2/FloatBar";
import { HelpBox } from "@/components/ui/Help";
import { watchCardTables } from "@/lib/card-tables";
import { digits } from "@/lib/utils";

/** **صلاحيةُ «الملخّصات المالية»** (SPEC §٦٥-د/٧) — **لا يملكها أحدٌ افتراضاً ولا المشرفُ الكامل**، فبندُها يُرسم لمن مُنحها بالاسم وحدَه
 *  (`useMyPermissions` — بندٌ لا يُرسم قبل الجواب ولا يظهر ثمّ يختفي). **والدورُ لا يقولها**: `adminOnly` يرسم البندَ لكلِّ `admin`، وأكثرُهم يُردّ عنها. */
const FINANCE_SUMMARY = "finance.summary";
/** **إدارةُ المال** — مرآةُ `AdminPermission.FINANCE_MANAGE` */
const FINANCE_MANAGE = "finance.manage";
/** قناةُ فيسبوك (SPEC §٩٤/٢) — صلاحيّةٌ حسّاسةٌ تُعطى بالاسم */
const FACEBOOK_MANAGE = "facebook.manage";
/** «الإحصاءات» — زياراتُ الموقع وتحميلاتُه وPlay، صلاحيّةٌ حسّاسةٌ تُعطى بالاسم */
const STATS_VIEW = "stats.view";

/** **أقسامُ اللوحة التسعة** (أمرُ المالك ٢٠٢٦-١٢-٠٧، البند ١٣، `design/OWNER-2026-12-07-PANEL-REORG.md`، SPEC §١٣٨) — **لكلِّ قسمٍ
 *  أيقونتُه**، وكلُّ صفحةٍ في قسمٍ واحدٍ لا اثنين، و`to` غائبةً تعني «لم تُبنَ بعد». **والأيقونةُ من الهوية** (Material Symbols Rounded).
 *
 *  **والجردُ مكتوبٌ لا مسكوتٌ عنه**: كلُّ مسارٍ في `App.tsx` إمّا بندٌ هنا، أو صفحةٌ فرعيّةٌ تُبلغ من بندها (`/drivers/:id/review` من
 *  «مراجعة الكباتن»، `/finance/country/:code` من «مالية الدولة»، `/account/password` من زرِّ الحساب)، أو `/m/payments` بتخطيط الهاتف بلا غلاف. */
type NavItem = {
  label: string;
  icon: string;
  to?: string;
  adminOnly?: boolean;
  /** **و`permission` لما لا يأتي بالدور**: صلاحيةٌ تُمنح بالاسم (§٦٦) — لا تُرسم لمن لا يملكها، والخادمُ يحرسها */
  permission?: string;
  /** **يراه المشرفُ أو حاملُ هذه الصلاحيّة** — أيُّهما */
  adminOrPermission?: string;
  /** **و`roles` لبندٍ يملكه دورٌ بعينه** (المالكُ والمراجع، §٨٢-ب) */
  roles?: string[];
  /** **ما يراه مراجعُ التحويلات** — وهو وحدَه ما يرى */
  reviewer?: boolean;
  /** **ما يراه بائعُ البطاقات** (§١٠٠-ب/٥) — وهو وحدَه ما يرى */
  seller?: boolean;
  /** **مجموعةُ ألسنة** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١٠): بنودٌ تؤدّي عملاً واحداً تُرسم في القائمة **بندًا واحداً** باسم المجموعة، وتصير
   *  ألسنةً في رأس كلِّ صفحةٍ منها. **ومساراتُها القديمةُ هي الألسنةُ نفسُها** — فلا رابطَ قديمٌ ينكسر. */
  hub?: keyof typeof HUBS;
  /** **ما ينتظر يداً في هذه الصفحة** — عددٌ بجانب اسمها، ويُقرأ ما دامت صفحةٌ من «التوصيل» مفتوحة */
  waits?: (attention: DeliveryAttention) => number;
  /** **من «التسويق»** (البند ١٣) — وحدَها ما يراه موظّفٌ لا يملك إلا صلاحيّةَ التسويق */
  marketing?: boolean;
};

const MARKETING = "marketing.manage";

/** **المجموعاتُ** — اسمُها وأيقونتُها في القائمة، وألسنتُها بنودُها بترتيبها */
export const HUBS = {
  alerts: { label: "الإشعارات", icon: "notifications" },
  numbers: { label: "الأرقام والتقارير", icon: "bar_chart" },
  subscriptions: { label: "الاشتراكات", icon: "card_membership" },
  skins: { label: "متجر المركبات", icon: "garage" },
  chats: { label: "المحادثات", icon: "forum" },
  pricing: { label: "التسعير", icon: "sell" },
  payments: { label: "الدفعات", icon: "payments" },
  finance: { label: "المالية", icon: "monitoring" },
  gateways: { label: "نظامُ الدفع والبطاقات المصرفيّة", icon: "account_balance" },
  cards: { label: "بطاقات TAXO", icon: "confirmation_number" },
  otp: { label: "رمز التحقّق", icon: "sms" },
  marketing: { label: "التسويق", icon: "campaign" },
  loyalty: { label: "المهامّ والمكافآت", icon: "trophy" },
  map: { label: "الخريطة والأماكن", icon: "local_airport" },
} as const;
type NavGroup = { id: string; label: string; icon: string; items: NavItem[] };

export const GROUPS: NavGroup[] = [
  {
    id: "home",
    // **«المتابعة» لا «الرئيسيّة»** (البند ٣-ج): صار «الرئيسيّة» بنداً فيه، واسمان متطابقان في القائمة ومسارِ «أين أنا» يُقرآن تكراراً
    label: "المتابعة",
    icon: "space_dashboard",
    items: [
      { label: "الرئيسيّة", icon: "home", to: "/overview" },
      { label: "أرقام السوق", icon: "space_dashboard", to: "/numbers", hub: "numbers" },
      { label: "الأعطال", icon: "bug_report", to: "/errors", adminOnly: true },
      // **لكلِّ موظّف** (أمرُ المالك ١٣/١٢ — إشعاراتُ الطاقم): كلٌّ يرى ما تغطّيه صلاحيّاتُه ويختار فئاتِه؛ والمعاينةُ للمالك ومن مُنح الاستلام
      { label: "الإشعارات", icon: "notifications", to: "/alerts", hub: "alerts" },
      { label: "إعدادات إشعاراتي", icon: "tune", to: "/alerts/settings", hub: "alerts" },
      { label: "معاينة الإشعارات", icon: "visibility", to: "/alerts/preview", permission: ACTIVITY_ALERTS, hub: "alerts" },
      { label: "الطوارئ", icon: "warning", to: "/emergencies" },
      { label: "التقارير والإحصاءات", icon: "bar_chart", to: "/reports", hub: "numbers" },
      { label: "إحصاءات الموقع والمتجر", icon: "query_stats", to: "/stats", permission: STATS_VIEW, hub: "numbers" },
      { label: "الميزات الجديدة", icon: "new_releases", to: "/new-features" },
    ],
  },
  {
    id: "captains",
    label: "الكباتن",
    icon: "badge",
    items: [
      // **«الكباتن» صفحةٌ واحدة** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ٤) — كانت «الكباتن والوثائق» و«مراجعة الكباتن» بندين لعملٍ واحد
      { label: "الكباتن ووثائقهم", icon: "badge", to: "/drivers" },
      { label: "حسابٌ جديد", icon: "person_add", to: "/accounts/new" },
      { label: "الاشتراكات والباقات", icon: "card_membership", to: "/subscriptions", hub: "subscriptions" },
      { label: "عروض الاشتراكات", icon: "redeem", to: "/offers", adminOnly: true, hub: "subscriptions" },
      { label: "السفراء والأيّامُ المجّانيّة", icon: "workspace_premium", to: "/subscriptions/gifts", hub: "subscriptions" },
      // **«الكباتن المؤسِّسون»** (أمرُ ٠٨/١٢ الثالث/أ/١٤ — SPEC §١٤٤): القائمةُ للقارئ، والإعداداتُ والأرقامُ للمالك
      { label: "الكباتن المؤسِّسون", icon: "workspace_premium", to: "/founders" },
      // **«حصّالة الكابتن»** (§١٤٦) — المفتاحُ والحدودُ والمجاميعُ للمالك وحدَه، والصفحةُ تقول ذلك لغيره
      { label: "حصّالة الكابتن", icon: "account_balance_wallet", to: "/savings", adminOnly: true },
      { label: "بلاغات الصور", icon: "hide_image", to: "/photo-reports", adminOnly: true },
      { label: "مركبات المتجر", icon: "garage", to: "/vehicle-skins", adminOnly: true, hub: "skins" },
      { label: "مشتريات المركبات", icon: "shopping_bag", to: "/vehicle-skins/purchases", adminOnly: true, hub: "skins" },
    ],
  },
  {
    id: "riders",
    label: "الركّاب والدعم",
    icon: "group",
    items: [
      { label: "الركّاب", icon: "group", to: "/riders" },
      { label: "الطلبات والشكاوى", icon: "support_agent", to: "/support" },
      { label: "النزاعات", icon: "gavel", to: "/disputes" },
      { label: "ملاحظات المستخدمين", icon: "rate_review", to: "/feedback" },
      { label: "غرف المحادثة", icon: "forum", to: "/chat-rooms", permission: TRIP_CHATS_READ, hub: "chats" },
      { label: "الرسائل المبلَّغ عنها", icon: "flag", to: "/chat-reports", permission: TRIP_CHATS_READ, hub: "chats" },
    ],
  },
  {
    id: "rides",
    label: "الرحلات والتسعير",
    icon: "route",
    items: [
      // **بالصلاحيّة لا بالدور** (أمرُ المالك ٢٠٢٦-١٢-٠٧ ليلاً الثالث/٤): المالكُ ومن مُنح «الخريطة الحيّة»
      // **والخريطةُ الواحدة** (أمرُ المالك ١٩/١٢): الحيّةُ وخريطةُ الكباتن والطلب بندٌ واحد — بثٌّ لحاملها، وأعدادٌ مجمَّعةٌ للمشرف
      { label: "الخريطة", icon: "map", to: "/live-map", adminOrPermission: LIVE_MAP_VIEW },
      { label: "الإحصاءات", icon: "insights", to: "/demand-stats", adminOnly: true },
      // **حدودُ المدن للإحصاءات** (أمرُ المالك ١٩/١٢ «خريطة الأردن» §٣) — لا أثرَ لها في سعرٍ ولا توزيع
      { label: "حدود المدن", icon: "map", to: "/city-boundaries", adminOnly: true },
      { label: "سجل الرحلات", icon: "route", to: "/rides" },
      { label: "دقّة وقت الوصول", icon: "timer", to: "/eta-accuracy" },
      // **«الفئات والتسعيرة» بندٌ واحد** (أمرُ المالك ١٩/١٢) — بدل «التسعيرة» و«فئات الرحلة»
      { label: "الفئات والتسعيرة", icon: "sell", to: "/categories-pricing", hub: "pricing" },
      { label: "مناطق التسعير", icon: "pin_drop", to: "/pricing-zones", hub: "pricing" },
      // **ليليّ · ذروة · طقس · جداولُ المدن** (أمرُ ٠٨/١٢ الرابع — SPEC §١٤٥): مطفأةٌ حتى يضبطها المالك
      { label: "التسعير الإضافيّ والمدن", icon: "price_change", to: "/pricing/surcharges", hub: "pricing" },
      // **تفضيلاتُ الرحلة** (أمرُ المالك ١٣/١٢، SPEC §١٦٦) — بلا كلام، مكيّف… لا تغيّر السعر
      { label: "تفضيلات الرحلة", icon: "tune", to: "/trip-preferences" },
      { label: "تقريب الأسعار وعرضها", icon: "price_change", to: "/fare-rounding", hub: "pricing" },
      { label: "مسارات بين المدن", icon: "alt_route", to: "/intercity" },
    ],
  },
  {
    // **التوصيل** (اللوحةُ المعتمدة، أمرُ المالك ٢٦/١٢)
    id: "delivery",
    label: "التوصيل",
    icon: "package_2",
    items: [
      { label: "التوصيل الآن", icon: "bolt", to: "/delivery" },
      { label: "المتاجر", icon: "storefront", to: "/delivery/stores", waits: (now) => now.stores_waiting },
      { label: "البلاغات والقرارات", icon: "gavel", to: "/delivery/reports", waits: (now) => now.reports_open + now.disputes_open + now.orders_short_paid },
      { label: "مستحقّات المتاجر", icon: "payments", to: "/delivery/settlements", waits: (now) => now.settlements_to_pay },
      { label: "شحن المحافظ", icon: "account_balance_wallet", to: "/delivery/topups", waits: (now) => now.topups_waiting },
      { label: "أجهزة الكاشير", icon: "point_of_sale", to: "/delivery/devices" },
      { label: "تقارير التوصيل", icon: "bar_chart", to: "/delivery/stats" },
      { label: "إعدادات التوصيل", icon: "tune", to: "/delivery/settings" },
    ],
  },
  {
    id: "money",
    label: "المال",
    icon: "account_balance_wallet",
    items: [
      // **«المالية» ودفعاتُ كليك** (أمرُ المالك ١٨/١٢ وإضافتُه) — لمن يدير المال وحدَه، والخادمُ يردّ غيرَه
      { label: "المالية — طلباتٌ تنتظر", icon: "pending_actions", to: "/finance/inbox", permission: FINANCE_MANAGE },
      { label: "دفعات كليك", icon: "smartphone", to: "/cliq", permission: FINANCE_MANAGE },
      { label: "المحافظ والسحب", icon: "account_balance_wallet", to: "/finance" },
      { label: "الدفعات", icon: "payments", to: "/payments", hub: "payments" },
      { label: "المدفوعات غير المؤكدة", icon: "pending_actions", to: "/payments/unconfirmed", hub: "payments" },
      { label: "المالية العامة", icon: "monitoring", to: "/finance/overview", permission: FINANCE_SUMMARY, hub: "finance" },
      { label: "مالية الدولة", icon: "receipt_long", to: "/finance/summary", permission: FINANCE_SUMMARY, hub: "finance" },
      // **فواتيرُ الرحلات** (أمرُ المالك ١٩/١٢) — عرضٌ وتنزيلٌ وتصدير، وبصلاحيّة «ماليّة الدولة» نفسِها
      { label: "فواتير الرحلات", icon: "receipt_long", to: "/trip-invoices", permission: FINANCE_SUMMARY },
      // **الحساباتُ وباقاتُ الركّاب** (أمرُ المالك ١٣/١٢، SPEC §١٦٧) — من أرقام «ماليّة الدولة» نفسِها وبصلاحيتها
      { label: "الحسابات", icon: "account_balance", to: "/accounts", permission: FINANCE_SUMMARY, hub: "finance" },
      { label: "باقات الركّاب", icon: "confirmation_number", to: "/rider-packages", permission: FINANCE_SUMMARY },
      { label: "نظام الدفع", icon: "account_balance", to: "/payment-system", hub: "gateways" },
      { label: "الدفع بالبطاقة المصرفية", icon: "credit_card", to: "/card-pay", hub: "gateways" },
      { label: "الدفع بالبطاقة عبر Whop", icon: "add_card", to: "/whop-pay", hub: "gateways" },
      { label: "حماية الدفع", icon: "verified_user", to: "/payment-protection", hub: "gateways" },
      {
        label: "تحويلات BaridiMob",
        icon: "swap_horiz",
        to: "/transfers",
        roles: ["owner", "payment_reviewer"],
        reviewer: true,
      },
      { label: "التحويل بين الدول", icon: "currency_exchange", to: "/cross-transfer" },
      { label: "بطاقات TAXO", icon: "confirmation_number", to: "/taxo-cards", hub: "cards" },
      { label: "دفعات البطاقات", icon: "inventory_2", to: "/card-batches", hub: "cards" },
      { label: "بيع البطاقات", icon: "point_of_sale", to: "/sell", roles: ["card_seller"], seller: true },
    ],
  },
  {
    id: "messages",
    label: "الإشعاراتُ والرسائل",
    icon: "forward_to_inbox",
    items: [
      { label: "قنوات رمز التحقّق (واتساب · SMS · البريد)", icon: "sms", to: "/otp-channels", adminOnly: true, hub: "otp" },
      { label: "قوالب رسائل الرمز", icon: "edit_note", to: "/otp-templates", adminOnly: true, hub: "otp" },
      { label: "عقود مزوّدي API", icon: "hub", to: "/providers", adminOnly: true },
    ],
  },
  {
    id: "growth",
    label: "التسويقُ والنموّ",
    icon: "rocket_launch",
    items: [
      // **صفحاتُ التحفيز** (البند ٣-ب، ٢٠٢٦-١٢-٠٧) — كانت داخل «الإشعارات الجماعية»؛ وللمشرف العامّ كما كانت
      // **«التسويق» مجموعةٌ واحدة** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١٢) — بصلاحيّة «التسويق» لا بالدور (البند ١٣)
      { label: "الحملات والإشعارات الجماعيّة", icon: "campaign", to: "/campaigns", permission: MARKETING, marketing: true, hub: "marketing" },
      // **قوالبُ الإشعارات** (أمرُ المالك ١٠/١٢ الثالث/ب/٥) — بصلاحيّة «إرسال إشعار» نفسِها
      { label: "قوالب الإشعارات", icon: "edit_note", to: "/notification-templates", permission: MARKETING, marketing: true, hub: "marketing" },
      { label: "الجمهور", icon: "groups", to: "/audience", permission: MARKETING, marketing: true, hub: "marketing" },
      // **«العروض»** (أمرُ المالك ١٢/١٢ الثالث) — عروضُ الركّاب والكباتن بحالاتها ومن يتحمّل خصمَها
      { label: "العروض", icon: "sell", to: "/marketing/offers", permission: MARKETING, marketing: true, hub: "marketing" },
      { label: "العروض والكوبونات", icon: "confirmation_number", to: "/promo-codes", permission: MARKETING, marketing: true, hub: "marketing" },
      { label: "الإحالات", icon: "share", to: "/referrals", permission: MARKETING, marketing: true, hub: "marketing" },
      // **«عرض الراكب الجديد»** (أمرُ المالك ٢٣/١٢) — أوّلُ رحلةٍ على TAXO؛ وفيه مال، فللمشرف العامّ
      { label: "عرض الراكب الجديد", icon: "person_add",to: "/first-ride", adminOnly: true, hub: "marketing" },
      // **«الدعوات»** (أمرُ المالك ٢٢/١٢) — الكباتنُ يدعون الركّاب: الترتيبُ وملصقاتُ السيارات
      { label: "الدعوات", icon: "forward_to_inbox", to: "/invites", permission: MARKETING, marketing: true, hub: "marketing" },
      { label: "اللافتات", icon: "image", to: "/marketing/banners", permission: MARKETING, marketing: true, hub: "marketing" },
      { label: "النتائج", icon: "insights", to: "/marketing/results", permission: MARKETING, marketing: true, hub: "marketing" },
      { label: "حملات الكباتن", icon: "workspace_premium", to: "/marketing/captain-campaigns", permission: MARKETING, marketing: true, hub: "marketing" },
      { label: "المهامّ والمستويات", icon: "star", to: "/levels", adminOnly: true, hub: "loyalty" },
      { label: "أهداف الكباتن", icon: "trophy", to: "/driver-goals", adminOnly: true, hub: "loyalty" },
      { label: "النقاط والولاء", icon: "card_membership", to: "/points", adminOnly: true, hub: "loyalty" },
      { label: "نقاط الهدايا", icon: "redeem", to: "/gift-points", adminOnly: true, hub: "loyalty" },
      { label: "حاسبة الهدايا", icon: "query_stats", to: "/gift-calculator", roles: ["owner"], hub: "loyalty" },
      { label: "فيسبوك", icon: "thumb_up", to: "/facebook", permission: FACEBOOK_MANAGE },
      { label: "الموقع", icon: "language", to: "/site", adminOnly: true },
      // **«تابعنا» — حساباتُ TAXO الرسميّة لكلِّ دولة** (أمرُ المالك ١١/١٢، SPEC §١٦٣) — الخادمُ يحرس الكتابةَ بالتسويق أو الإعدادات
      { label: "تابعنا — حسابات التواصل", icon: "share", to: "/social-links", permission: MARKETING, marketing: true, hub: "marketing" },
    ],
  },
  {
    id: "staff",
    label: "الموظّفون والصلاحيّات",
    icon: "manage_accounts",
    items: [
      { label: "المستخدمون والصلاحيات", icon: "manage_accounts", to: "/users" },
      { label: "سجل التدقيق", icon: "history", to: "/audit" },
      { label: "الأمان", icon: "shield", to: "/security" },
      { label: "أجهزة الموظّفين", icon: "smartphone", to: "/staff-devices", permission: SECURITY_MANAGE },
      // **«الأرقام المقفلة»** (أمرُ المالك ١٣/١٢) — كلُّ الطاقم يرى بنطاق دوله، والفكُّ بصلاحيّةٍ يفرضها الخادم
      { label: "الأرقام المقفلة", icon: "lock", to: "/otp-locks" },
      { label: "تطبيق المشرف", icon: "download", to: "/admin-app" },
    ],
  },
  {
    id: "settings",
    label: "الإعدادات",
    icon: "settings",
    items: [
      { label: "الإعدادات العامّة", icon: "settings", to: "/settings" },
      // **«العمولة والإطلاق»** (أمرُ المالك ٢١/١٢ الثاني، البند ٢) — للمالك، لكلِّ دولةٍ في مكانٍ واحد
      { label: "العمولة والإطلاق", icon: "price_change", to: "/commission-launch", roles: ["owner"] },
      { label: "الدول والحدود", icon: "public", to: "/markets" },
      { label: "المدن وصانعو السيارات وطرازاتها", icon: "location_city", to: "/catalog" },
      { label: "متطلّبات الوثائق", icon: "rule", to: "/document-requirements" },
      { label: "إصدارات التطبيقات", icon: "system_update", to: "/releases", adminOnly: true },
      // **أزرارُ الشريط العائم لكلِّ تطبيقٍ ودولة** (أمرُ المالك ٢٠٢٦-١٢-١٠، البند ٧) — والخادمُ يحرسه بـ`settings.write`
      { label: "أزرار الشريط العائم", icon: "smartphone", to: "/nav-bars", adminOnly: true },
      // **وضعُ الثلج في الافتتاحيّة** (قرارُ المالك ٢٠٢٦-١٢-١٠ مساءً) — مطفأٌ افتراضاً، والخادمُ يحرسه بـ`settings.write`
      { label: "المظهر الموسميّ", icon: "palette", to: "/seasonal", adminOnly: true },
      // **«تقييمك يهمّنا» داخل التطبيقين** (أمرُ المالك ٢٠٢٦-١٢-١١، SPEC §١٦٢/٨) — مطفأٌ لكلِّ تطبيقٍ ودولة، والخادمُ يحرسه بـ`settings.write`
      { label: "التقييم داخل التطبيق", icon: "star", to: "/app-rating", adminOnly: true },
      { label: "السياسات والشروط", icon: "policy", to: "/policies", adminOnly: true },
      { label: "الأماكن", icon: "local_airport", to: "/places", hub: "map" },
      { label: "المرافق", icon: "local_parking", to: "/facilities", hub: "map" },
      { label: "مراجعة الخريطة", icon: "edit_location_alt", to: "/map-review", hub: "map" },
      { label: "أماكن بلا اسم عربي", icon: "translate", to: "/map-names", hub: "map" },
    ],
  },
];

/** **أيُرسم هذا البندُ لهذا الداخل؟** — بيتُ الشرط الواحد: القائمةُ والرئيسيّةُ (`useNavAccess`) تقرآنه، فلا تعرض الرئيسيّةُ بطاقةً لصفحةٍ
 *  لا يراها في القائمة (البند ٣-ج، ٢٠٢٦-١٢-٠٧). **والخادمُ يحرس الباب على كلِّ حال** — هذا رسمٌ لا صلاحيّة. */
function allowed(
  item: NavItem,
  { roles, isAdmin, held }: { roles: readonly string[] | undefined; isAdmin: boolean; held: ReadonlySet<string> | null },
): boolean {
  const reviewerOnly = Boolean(roles?.includes("payment_reviewer") && !roles?.includes("admin"));
  const sellerOnly = Boolean(roles?.includes("card_seller") && !roles?.includes("admin"));
  // **موظّفُ التسويق وحدَه** (البند ١٣): لا يملك قراءةَ القوائم ويملك التسويق ⇐ لا يرى إلا قسمَه والرئيسيّة
  const marketingOnly = Boolean(held && !held.has("read.only") && held.has(MARKETING) && !roles?.includes("owner"));
  if (marketingOnly && !(item.marketing || item.to === "/overview")) return false;
  return (
    (reviewerOnly ? item.reviewer === true : sellerOnly ? item.seller === true : true) &&
    (!item.roles || item.roles.some((role) => roles?.includes(role))) &&
    // **مشرفٌ أو حاملُ صلاحيّة** (`adminOrPermission`، الخريطةُ الواحدة ١٩/١٢): المشرفُ يرى أعدادَها المجمَّعة، وحاملُ «الخريطة الحيّة» يرى بثَّها
    (!item.adminOrPermission || isAdmin || held?.has(item.adminOrPermission) === true) &&
    (!item.adminOnly || isAdmin) &&
    (!item.permission || held?.has(item.permission) === true)
  );
}

/** **أدوارُ الداخل كما تقرؤها القائمة** — ونظيرُ المالك (كاملُ الصلاحيّات، أمرُ المالك ٢٠٢٦-١٢-١٢) يُقرأ معه «owner»، فيرى كلَّ بندٍ للمالك. */
function useSeenRoles(): readonly string[] | undefined {
  const { user } = useSession();
  const ownerLike = useActsAsOwner();
  if (!ownerLike || user?.roles?.includes("owner")) return user?.roles;
  return [...(user?.roles ?? []), "owner"];
}

/** **ما يفتحه الداخلُ من صفحات القائمة** — `to` مسارُ بندٍ في القائمة (أو صفحةٌ تحته)؛ وما لا بندَ له لا يُعرض */
export function useNavAccess(): (to: string) => boolean {
  const { isAdmin } = useSession();
  const roles = useSeenRoles();
  const held = useMyPermissions();
  return (to: string) => {
    const found = locate(to.split("?")[0]);
    return found !== null && allowed(found.item, { roles, isAdmin, held });
  };
}

/** **تطبيعُ البحث**: بلا تشكيلٍ ولا تطويل، والهمزاتُ ألفٌ والتاءُ المربوطةُ هاء — «الاعطال» تجد «الأعطال». */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

/** **أين أنا** — البندُ الأطولُ مطابقةً للمسار (`/drivers/abc/review` تحت «مراجعة الكباتن واعتمادهم»، `/finance/country/JO` تحت «المال»). */
export function locate(pathname: string): { group: NavGroup; item: NavItem } | null {
  let best: { group: NavGroup; item: NavItem } | null = null;
  let length = -1;
  for (const group of GROUPS) {
    for (const item of group.items) {
      if (!item.to) continue;
      const hit = pathname === item.to || pathname.startsWith(`${item.to}/`);
      if (hit && item.to.length > length) {
        best = { group, item };
        length = item.to.length;
      }
    }
  }
  if (best) return best;
  // صفحاتٌ فرعيّةٌ لا يبدأ مسارُها ببندها
  if (/^\/drivers\/[^/]+\/review/.test(pathname)) {
    const group = GROUPS.find((g) => g.id === "captains")!;
    return { group, item: group.items.find((i) => i.to === "/drivers")! };
  }
  return null;
}

/** **الشريطُ العائم داخل «التوصيل»** — صفحاتُه الخمسُ الأكثرُ فتحاً، و«القائمة» في الترويسة كما هي */
const DELIVERY_BAR: NavDest[] = [
  { key: "stores", to: "/delivery/stores", label: "المتاجر", icon: "storefront", fx: "tag" },
  { key: "decisions", to: "/delivery/reports", label: "القرارات", icon: "gavel", fx: "help" },
  { key: "now", to: "/delivery", label: "الآن", icon: "bolt", fx: "route" },
  { key: "dues", to: "/delivery/settlements", label: "المال", icon: "payments", fx: "cash" },
  { key: "stats", to: "/delivery/stats", label: "التقارير", icon: "bar_chart", fx: "chart" },
];

const FOLD_KEY = "taxo.panel.nav-folded";

function readFolded(): Set<string> {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem(FOLD_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

function writeFolded(folded: Set<string>): void {
  try {
    localStorage.setItem(FOLD_KEY, JSON.stringify([...folded]));
  } catch {
    // **تخزينٌ محجوب**: الطيُّ يبقى لهذه الجلسة وحدَها
  }
}

/** **ألسنةُ المجموعة** (أمرُ المالك ٢٠٢٦-١٢-٠٨، البند ١٠) — في رأس كلِّ صفحةٍ من مجموعة: بنودُها المسموحةُ ألسنةً، والمفتوحُ منها قائم.
 *  **والمسارُ القديمُ هو اللسانُ نفسُه** — فالروابطُ والإشعاراتُ القديمةُ تفتح اللسانَ الصحيح بلا تحويل. */
function HubTabs() {
  const { pathname } = useLocation();
  const { isAdmin } = useSession();
  const roles = useSeenRoles();
  const held = useMyPermissions();
  const here = locate(pathname);
  const hub = here?.item.hub;
  if (!hub) return null;
  const members = GROUPS.flatMap((group) => group.items).filter(
    (item) => item.hub === hub && item.to && allowed(item, { roles, isAdmin, held }),
  );
  if (members.length < 2) return null;
  return (
    <nav className="ad-hub-tabs" aria-label={HUBS[hub].label}>
      {members.map((item) => (
        <NavLink key={item.to} to={item.to!} end className={({ isActive }) => (isActive ? "on" : undefined)}>
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

/** **مسارُ التنقّل** — «القسم › الصفحة»، وللصفحة الفرعيّة «القسم › بندُها › عنوانُها». القسمُ يفتح أوّلَ صفحةٍ فيه. */
function Crumbs({ title }: { title: string }) {
  const { pathname } = useLocation();
  const here = locate(pathname);
  if (!here) return null;
  const first = here.group.items.find((item) => item.to)?.to;
  const deeper = here.item.to !== pathname && here.item.label !== title;
  return (
    <nav aria-label="مسار التنقّل" className="ad-crumbs">
      {first ? <NavLink to={first}>{here.group.label}</NavLink> : <span>{here.group.label}</span>}
      <span aria-hidden="true" className="ad-crumbs-sep">‹</span>
      {deeper && here.item.to ? (
        <>
          <NavLink to={here.item.to}>{here.item.label}</NavLink>
          <span aria-hidden="true" className="ad-crumbs-sep">‹</span>
          <span aria-current="page">{title}</span>
        </>
      ) : (
        <span aria-current="page">{here.item.label}</span>
      )}
    </nav>
  );
}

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
  help,
  actions,
  children,
}: {
  title: string;
  /** **سطرُ وصفٍ واحد** (البند ٣-ب) — وما زاد في `help` */
  subtitle?: string;
  /** **الشرحُ الطويل** — مطويٌّ في صندوق «؟» تحت السطر */
  help?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, isAdmin, signOut } = useSession();
  const seenRoles = useSeenRoles();
  const held = useMyPermissions();
  const { dark, toggle } = useTheme();
  // **درجُ القائمة على الهاتف** — يُغلق بالتنقّل، وبالنقر خارجه، وبـEsc
  const [menu, setMenu] = useState(false);
  const nav = useRef<HTMLElement | null>(null);
  // **الجداولُ الخامُ بطاقاتٌ على الهاتف** (`lib/card-tables.ts`) — يكتب اسمَ العمود على كلِّ خليّة
  const page = useRef<HTMLElement | null>(null);
  useEffect(() => (page.current ? watchCardTables(page.current) : undefined), []);
  // **مربّعُ البحث في القائمة** (البند ١٣/٢) — يُصفّي البنودَ باسمها، ويفتح كلَّ قسمٍ فيه نتيجة
  const [query, setQuery] = useState("");
  // **الأقسامُ تُطوى** (البند ١٣/٣) — وما فيه الصفحةُ المفتوحةُ مفتوحٌ دائماً
  const [folded, setFolded] = useState<Set<string>>(readFolded);
  const active = locate(pathname)?.group.id ?? null;
  const activeHub = locate(pathname)?.item.hub ?? null;
  const { country } = useCountry();
  const barKeys = useCountryConfig(country)?.nav_bars?.supervisor;
  const inDelivery = active === "delivery";
  const bar = inDelivery
    ? DELIVERY_BAR
    : barOf(barKeys, (to) => {
        const found = locate(to);
        return found !== null && allowed(found.item, { roles: seenRoles, isAdmin, held });
      });
  const attention = useDeliveryAttention(country, inDelivery, 30);
  /** صفحةُ التوصيل المفتوحة — وملفُّ متجرٍ أو كشفُه تحت بنده */
  const herePath = inDelivery ? (locate(pathname)?.item.to ?? null) : null;
  const waiting = (item?: NavItem): number => (attention && item?.waits ? item.waits(attention) : 0);
  const toggleGroup = (id: string) =>
    setFolded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      writeFolded(next);
      return next;
    });

  useEffect(() => {
    setMenu(false);
  }, [pathname]);

  // **والدرجُ طبقةُ رجوع** (قِيس على S21 بتطبيق المشرف ٠٩/١٢): بغيرها كان زرُّ الجهاز يرجع في التاريخ والدرجُ مفتوح — فتُفتح
  // الصفحةُ السابقةُ ويُغلق الدرجُ بالتنقّل، بدل أن يُغلق الدرجُ وحدَه والصفحةُ في مكانها
  useBackLayer(menu, () => setMenu(false));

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

        {reviewerOnly || sellerOnly ? null : (
          <div className="ad-nav-search">
            <Icon name="search" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث في القائمة"
              aria-label="ابحث في أقسام اللوحة"
            />
          </div>
        )}

        <nav ref={nav} className="ad-nav scr">
          {GROUPS.map((group) => {
            const needle = fold(query);
            const matched = group.items.filter(
              (item) =>
                allowed(item, { roles: seenRoles, isAdmin, held }) &&
                (!needle ||
                  fold(item.label).includes(needle) ||
                  fold(group.label).includes(needle) ||
                  (item.hub !== undefined && fold(HUBS[item.hub].label).includes(needle))),
            );
            // **المجموعةُ بندٌ واحد** (البند ١٠) — باسمها وأيقونتها، ويقود إلى أوّلِ ألسنتها المسموحة
            const seen = new Set<string>();
            const items: NavItem[] = [];
            for (const item of matched) {
              if (!item.hub) {
                items.push(item);
              } else if (!seen.has(item.hub)) {
                seen.add(item.hub);
                items.push({ ...item, label: HUBS[item.hub].label, icon: HUBS[item.hub].icon });
              }
            }
            if (items.length === 0) return null;
            const open = Boolean(needle) || group.id === active || !folded.has(group.id);
            return (
              <div key={group.id} className="ad-nav-group">
                <button
                  type="button"
                  className="ad-nav-label"
                  aria-expanded={open}
                  aria-controls={`ad-nav-${group.id}`}
                  onClick={() => toggleGroup(group.id)}
                  disabled={group.id === active && !needle}
                >
                  <Icon name={group.icon} />
                  <span>{group.label}</span>
                  <Icon name={open ? "expand_less" : "expand_more"} className="ad-nav-chev" />
                </button>
                <div id={`ad-nav-${group.id}`} hidden={!open}>
                {items.map((item) =>
                  item.to ? (
                    <NavLink
                      key={item.label}
                      to={item.to}
                      // `end` — «مركبات المتجر» لا تبقى نشطةً تحت «مشتريات المركبات»
                      end
                      className={({ isActive }) =>
                        isActive || item.to === herePath || (item.hub !== undefined && item.hub === activeHub) ? "ad-nav-item on" : "ad-nav-item"
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon name={item.icon} fill={isActive || (item.hub !== undefined && item.hub === activeHub)} />
                          <span>{item.label}</span>
                          {waiting(item) ? (
                            <span className="ad-nav-count" aria-label={`ينتظر: ${waiting(item)}`}>
                              {digits(waiting(item))}
                            </span>
                          ) : null}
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
              </div>
            );
          })}
          {fold(query) && !GROUPS.some((g) => g.items.some((i) => fold(i.label).includes(fold(query)))) ? (
            <p className="ad-nav-empty">لا صفحةَ بهذا الاسم</p>
          ) : null}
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
        {/* **قصاصةُ أعلى الشاشة في `.ad-head` نفسِها** (`--t2-safe-top`/`--t2-page-top` من مكوّن الحوافّ المشترك) — والترويسةُ تتحرّك مع الصفحة (أمرُ المالك ١٥/١٢ الثالث) */}
        <header className="ad-head">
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
        <AppNotices />

        {/* خلفيّةُ أيقونات TAXO بشفافيّة القوائم (أمرُ المالك العشرون/٣، لوحةُ v43: ٣٫٥٪ فاتحاً و٤٫٥٪ داكناً) */}
        <main ref={page} className="ad-page safe-bottom t2-ico t2-ico-list">
          <div className="ad-page-head">
            <div className="ad-page-titles">
              <Crumbs title={title} />
              <h1 className="ad-page-title">{title}</h1>
              {subtitle ? <p className="ad-page-sub">{subtitle}</p> : null}
              {help ? <HelpBox>{help}</HelpBox> : null}
            </div>
            {actions ? <div className="ad-page-actions">{actions}</div> : null}
          </div>
          <HubTabs />
          <Topics>{children}</Topics>
        </main>
        {/* **الشريطُ العائم v3** (أمرُ المالك ٢٠٢٦-١٢-١٠، البندان ٦ و٧) — أزرارُه من اللوحة لدولتها (`nav_bars.supervisor`)، وما لا يفتحه
            الموظّفُ يُسقط (`lib/nav-bar.ts`)، و«القائمة» تفتح الدرج كما كانت */}
        <div className="ad-tabbar ad-tabbar-float" data-testid="tabbar">
          <FloatBar
            label="التنقّل السريع"
            active={
              inDelivery
                ? bar.findIndex((dest) => dest.to === herePath)
                : bar.findIndex((dest) => dest.to !== "" && (pathname === dest.to || pathname.startsWith(`${dest.to}/`)))
            }
            onPick={(i) => {
              const dest = bar[i];
              if (dest.key === "menu") setMenu(true);
              else if (dest.to !== pathname) navigate(dest.to);
            }}
            items={bar.map((dest) => {
              const count = inDelivery ? waiting(locate(dest.to)?.item) : 0;
              return { key: dest.key, label: dest.label, icon: dest.icon, fx: dest.fx, badge: count ? digits(count) : null };
            })}
          />
        </div>
      </div>
    </div>
  );
}
