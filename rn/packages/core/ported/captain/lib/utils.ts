import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge"; import { language } from "@/lib/i18n";

/** مقاساتُ الخط كما في `DESIGN.md` §6 — و`check:scale` يمنع افتراقها عنه.
 *
 * **لماذا تُذكر هنا أصلاً**: `tailwind-merge` يعرف سلالم Tailwind الافتراضية
 * لا سلّمنا. ومقاساتُنا **بالبكسل** (`text-14.5`) لا بمقاسات القُمصان
 * (`text-sm`)، فلا يتعرّف عليها كمقاسِ خطٍّ ويصنّفها **لوناً** — فتتصادم
 * `text-14` مع `text-ink` في نداءٍ واحد ويسقط أحدهما بصمت.
 *
 * وهذا وقع فعلاً مرتين قبل أن يُكتشف: تسميةُ الشريط السفلي خرجت بلا مقاس
 * (`cn("block text-9.5 text-ink")` أسقط 9.5)، وزرُّ «طلب سحب» خرج **بنصٍّ
 * غير مرئي** — `text-14` أسقط `text-accent-ink` فورث الزرُّ لونَ النص الفاتح
 * على تعبئةٍ فاتحة. البناءُ أخضر في الحالتين، و`check:scale` لا يراهما لأن
 * الصنفَ مكتوبٌ صحيحاً وموجودٌ في CSS — الذي يحذفه هو الدمج وقت التشغيل.
 */
// prettier-ignore
const FONT_SIZES = [
  "8.5", "9", "9.5", "10", "10.5", "11", "11.5", "12", "12.5", "13", "13.5",
  "14", "14.5", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24",
  "25", "26", "30", "32", "34", "38", "44",
];

const twMerge = extendTailwindMerge({
  override: { classGroups: { "font-size": [{ text: FONT_SIZES }] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** **المصفى الوحيد لكل رقمٍ يُعرض** (قرارُ المالك 2026-08-19).
 *
 * كان المشروعُ يعرض الأرقامَ عربيةً-هنديةً (`digits`)، فانقلب الاتجاه:
 * كلُّ رقمٍ يراه المستخدم **لاتينيٌّ**، والدالةُ نفسُها بقيت مكانَها وانقلب
 * عملُها — فلا تحويلَ مكتوبٌ في شاشة، ولا موضعان يقرّران شكلَ الرقم.
 *
 * **وهي تطبيعٌ لا تجريد**: تقبل ما وصلها بأيِّ خانةٍ (عربية-هندية أو فارسية)
 * وتُخرج `[0-9]`، فتصلح لنصٍّ آتٍ من `toLocaleString` كما تصلح لرقمٍ من
 * الخلفية. ولا تحذف غيرَ الخانات — الفواصلُ والرموزُ والنصُّ يبقى.
 *
 * **ولا تمرّ القيمةُ عبر `Number`** أبداً: المالُ يصل نصّاً بثلاث خانات
 * (`NUMERIC(12,3)`)، وتمريرُه عبر float يفقد دقّتَه حيث لا يُلاحظ (SPEC §14).
 * فالتبديلُ على الخانات لا على القيمة، ويصلح للمال ولغيره سواءً.
 */
/** **متوسّطُ تقييمٍ يُرسم أو لا يُرسم** (§٦٢-ب/٤٩) — النجومُ من 1 إلى 5 (قيدُ `rating_stars_range`)، **فمتوسّطُ الصفر لا يقع إلا بلا
 *  تقييم**، وتخزّنه الخلفيةُ «0.00» (`ratings.refresh_driver_average`). و«★ 0.00» تُقرأ «قيّمه الناسُ صفراً» وهو لم يُقيَّم بعد —
 *  **فـ`null` = لا نجمةَ ولا رقم**، كما لا يُرسم صفرُ الرحلات. */
export function ratedAverage(value: string | null | undefined): string | null {
  return value !== null && value !== undefined && Number(value) > 0 ? value : null;
}

export function digits(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** **لغةُ العرض مكتوبةٌ لا مفترَضة.**
 *
 * `"ar"` يعطي خاناتٍ لاتينيةً في ICU اليوم و`"ar-EG"` يعطي عربيةً-هندية —
 * والأولُ افتراضٌ قد يتبدّل بترقية مكتبة، وهو بعينه ما علّمه `check:target`:
 * القيمةُ التي يعتمد عليها العرضُ تُكتب صراحةً. و`-u-nu-latn` يثبّت الخانات
 * لاتينيةً ويُبقي أسماءَ الشهور عربية.
 */
// **وبالفرنسيّة أسماءُ شهورٍ فرنسيّة بخاناتٍ لاتينيّة** (SPEC §٧٣-هـ المرحلة ٥) — والعربيّةُ كما كانت حرفاً
export const DISPLAY_LOCALE = language === "fr" ? "fr-u-nu-latn" : "ar-u-nu-latn";

/** **وجوهُ العملات من الخلفية لا من هنا** (SPEC §٧٣-ج/١٢) — علامتُها واسمُها وخاناتُها تُنشر مع كلِّ دولةٍ في `/config`
 *  (`core/currency.py`)، **ويُملأ هذا السجلُّ لحظةَ وصولها** قبل أن تُرسم شاشة (`registerCurrencies` في `lib/config.tsx`).
 *
 *  **كانت العلامةُ مكتوبةً هنا بالسوقين** (`{ JOD: "د.أ", LYD: "د.ل" }`) — **فسوقٌ ثالثٌ يُرسم رمزاً خاماً** ولا يفشل شيء. */
interface CurrencyFace {
  label: string;
  name: string;
  decimals: number;
  /** **خاناتُ العرض** (SPEC §٧٣-ج/٧) — ما يُرسم بعد الفاصلة، **ولا تنزل عن `decimals`** (الخلفيةُ تردّه) */
  display: number;
  /** **الصحيحُ بلا كسور** (أمرُ المالك ٢٠٢٦-١١-١٩): «8 د.ل» لا «8.000 د.ل»، وبكسرٍ بخانات العرض («8.50») — للرسم وحدَه */
  trim: boolean;
}
const CURRENCY_FACES = new Map<string, CurrencyFace>();

export function registerCurrencies(
  countries: ReadonlyArray<{
    currency: string;
    currency_label: string;
    currency_name: string;
    currency_decimals: number;
    display_decimals?: number;
    display_trim_whole?: boolean;
  }>,
): void {
  for (const country of countries) {
    CURRENCY_FACES.set(country.currency, {
      label: country.currency_label,
      name: country.currency_name,
      decimals: country.currency_decimals,
      display: country.display_decimals ?? country.currency_decimals,
      trim: country.display_trim_whole ?? false,
    });
  }
}

/** **خاناتُ العملة** — وثلاثٌ لما لا يُعرف بعد، كما كانت الصياغةُ قبل §٧٣ حرفاً. */
export function currencyDecimals(currency: string | null | undefined): number {
  return (currency ? CURRENCY_FACES.get(currency)?.decimals : undefined) ?? 3;
}

/** **خاناتُ العرض** (SPEC §٧٣-ج/٧) — يضبطها المشرفُ لكلِّ دولة، **للرسم وحدَه**: الإدخالُ والسلكُ بـ`currencyDecimals` لأن المالَ
 *  يُحسب بها، فلا يُكتب مبلغٌ بخاناتٍ لا يحملها. **وسكوتُه خاناتُ العملة نفسُها** — فلا يتغيّر رسمٌ بلا قرار. */
export function displayDecimals(currency: string | null | undefined): number {
  return (currency ? CURRENCY_FACES.get(currency)?.display : undefined) ?? currencyDecimals(currency);
}

/** **أيُرسم المبلغُ الصحيحُ بلا كسور؟** (أمرُ المالك ٢٠٢٦-١١-١٩، ليبيا) — من `/config` (`display_trim_whole`)، وسكوتُه لا. */
export function trimsWhole(currency: string | null | undefined): boolean {
  return Boolean(currency && CURRENCY_FACES.get(currency)?.trim);
}

/** **المبلغُ للعرض بخانات عملته وفاصلِ الآلاف** (SPEC §٧٦-ع/٢) — الرقمُ وحدَه، والعلامةُ بجانبه (`CURRENCY_LABEL`). **كانت شاشاتُ
 *  الدفع والاشتراك ترسم `digits(…)` كما وصل** — «200.000» و«6000.000 د.ج» بلا فاصل. **نصّيٌّ لا يمرّ بـ`Number`** (SPEC §14)، وبقواعد
 *  `formatMoney` في تطبيق الراكب حرفاً: لا يُخفى كسرٌ في عملةٍ بلا كسور — يُعرض كما وصل. */
export function formatAmount(amount: string | null | undefined, currency: string | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") return "—";

  const negative = amount.trimStart().startsWith("-");
  const [whole = "0", fraction = ""] = digits(amount).replace("-", "").split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  // **الصحيحُ بلا كسور** حيث اختاره المشرف («8 د.ل») — والكسرُ بخانات العرض («8.50»)، ولا تُخفى خانةٌ غيرُ صفريّة
  if (trimsWhole(currency) && !/[1-9]/.test(fraction)) return `${negative ? "−" : ""}${grouped}`;
  const places = displayDecimals(currency);
  const padded = (fraction + "000").slice(0, places);
  // **ولا تُقطع خانةٌ غيرُ صفريّةٍ بعد خانات العرض** — سعرُ دقيقة الانتظار بأربع (تعرفةُ الهيئة 0.0576)، وقطعُه كان يُري 0.057
  // (وما دون الثلاث كما كان: الكسرُ كاملاً — «150.500 د.ج»)
  const beyond = /[1-9]/.test(fraction.slice(places));
  const shown = beyond ? (places < 3 ? fraction : fraction.replace(/0+$/, "")) : padded;
  return `${negative ? "−" : ""}${grouped}${shown ? `.${shown}` : ""}`;
}

/** **صفرُ العملة نصّاً** — «0.000» للأردنيّ والليبيّ و«0» للجزائريّ. **ولا `"0.000"` مكتوبةٌ في شاشة** (الحارس `check:market-literals`). */
export function zeroAmount(currency: string | null | undefined): string {
  const places = trimsWhole(currency) ? 0 : displayDecimals(currency);
  return places > 0 ? `0.${"0".repeat(places)}` : "0";
}

/** **أصفرٌ هذا المبلغ؟** — نصّيّاً لا بعائم: «0» و«0.000» و«-0.000» صفرٌ بأيِّ خانات. */
export function isZeroAmount(amount: string | null | undefined): boolean {
  return /^-?0+(\.0+)?$/.test((amount ?? "").trim());
}

/** تسميةُ العملة للعرض — **بيتٌ واحدٌ يقرؤه الجميع**.
 *
 * **ونزل هنا من `rideFormat` في 2026-09-07 ولم يُنسخ**: `CURRENCY_LABEL`
 * ما زال يُصدَّر من هناك لثلاثين قارئاً، **لكنّه صار قراءةً لهذا الجدول لا
 * جدولاً ثانياً** — وجدولان بقيمتين متساويتين اليومَ يفترقان يومَ يُضاف
 * سوقٌ ثالث.
 *
 * **والعلّةُ التي أنزلته**: صندوقُ اللافتات مكوّنٌ **متطابقٌ بايتاً** في
 * التطبيقين (`check:storefront-card`)، **فسطرُ استيرادٍ مختلفُ المسار يوقف
 * الحارس** — وتطبيقُ الراكب يقرؤها من `@/lib/utils` منذ البداية.
 */
export function currencyLabel(currency: string | null | undefined): string {
  return currency ? (CURRENCY_FACES.get(currency)?.label ?? currency) : "";
}

/** اسمُ العملة كاملاً — من السجلِّ نفسِه. */
export function currencyName(currency: string | null | undefined): string {
  return currency ? (CURRENCY_FACES.get(currency)?.name ?? currency) : "";
}

/** العكسُ: يقبل ما يكتبه المستخدم بأيِّ الخانتين ويعيد `[0-9]` وحدها.
 *
 * **وهو حاجةٌ لا زينة**: لوحةُ مفاتيحَ عربيةٌ تُخرج `٢٠٢٠`، و`Number("٢٠٢٠")`
 * هي `NaN` — فحقلٌ يمرّرها كما هي يُرسل `null` إلى الخلفية، وحقلٌ ينظّفها بـ
 * `\D` يمحوها كلَّها فيبقى فارغاً وزرُّه معطَّلاً **بلا سببٍ مكتوب**. وكلا
 * الشكلين وقع في هذا المشروع.
 *
 * ويشمل الخانات الفارسية (`۰-۹`) أيضاً: لوحاتُ المفاتيح تُخرجها في بعض
 * الأجهزة، وهي تُقرأ عربيةً لمن يكتبها.
 */
export function toLatinDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^0-9]/g, "");
}

/** مفتاحُ عدم تكرارٍ للمال (SPEC القسم 14، §١٠٣ B/24) — **يُولَّد مرّةً ويُعاد في كلِّ محاولةٍ للعملية نفسِها**، فإعادةٌ بعد ردٍّ ضاع
 *  في شبكةٍ ضعيفة لا تشتري مرّتين. نسخةُ `customer-app/src/lib/utils.ts` حرفاً. */
export function newIdempotencyKey(prefix: string) {
  const random =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${random}`.slice(0, 64);
}
