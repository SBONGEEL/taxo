import { clsx, type ClassValue } from "clsx";
import { countOf, HOURS, MINUTES } from "@/lib/arabic-count";
import { extendTailwindMerge } from "tailwind-merge"; import { language, tr } from "@/lib/i18n";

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

/** **صفرُ العملة نصّاً** — «0.000» للأردنيّ والليبيّ و«0» للجزائريّ. **ولا `"0.000"` مكتوبةٌ في شاشة** (الحارس `check:market-literals`). */
export function zeroAmount(currency: string | null | undefined): string {
  const places = trimsWhole(currency) ? 0 : displayDecimals(currency);
  return places > 0 ? `0.${"0".repeat(places)}` : "0";
}

/** **أصفرٌ هذا المبلغ؟** — نصّيّاً لا بعائم: «0» و«0.000» و«-0.000» صفرٌ بأيِّ خانات. */
export function isZeroAmount(amount: string | null | undefined): boolean {
  return /^-?0+(\.0+)?$/.test((amount ?? "").trim());
}

/** تسميةُ العملة للعرض — **لا يُعرض الرمزُ الخام في واجهةٍ عربية**.
 *
 * كان حقلُ مبلغ الشحن يعرض `JOD` لاحقةً بينما كلُّ سطرِ مالٍ آخر يعرض «د.أ»
 * (دَينٌ مسجَّلٌ في `CLAUDE.md`)، ثم استنسختُه في ورقة الشحن الجديدة — فصار
 * البيتُ الواحد للتسمية هو الإصلاح: `formatMoney` يقرؤه، وكذلك أيُّ لاحقةِ حقل.
 */
export function currencyLabel(currency: string | null | undefined): string {
  return currency ? (CURRENCY_FACES.get(currency)?.label ?? currency) : "";
}

/** اسمُ العملة كاملاً — لسطرٍ واحدٍ تحت المبلغ الكبير في طبقة الدفع
 *  (`t.jodFull` في تصميم الراكب). ويسكن هنا لا في الشاشة، لأن تسميةَ العملة
 *  دَينٌ أُغلق مرةً بجعلها بيتاً واحداً؛ وبيتان لها يفترقان كما افترقا. */
export function currencyName(currency: string | null | undefined): string {
  return currency ? (CURRENCY_FACES.get(currency)?.name ?? currency) : "";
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

/** المبالغ نصوصٌ من الخلفية ولا تُحوَّل إلى `number` (SPEC القسم 4).
 *
 * `Intl.NumberFormat` يأخذ رقماً فيمرّ المال بالفاصلة العائمة ولو للعرض —
 * فالتنسيق هنا نصّيٌّ بحت: **خاناتُ العملة** (ثلاثٌ للأردنيّ والليبيّ كما كانت حرفاً، ولا شيءَ للجزائريّ — SPEC §٧٣)،
 * وفاصلة كل ثلاث خانات صحيحة. الرقم يبقى كما حسبته الخلفية حرفاً بحرف — **ولا يُخفى كسرٌ في عملةٍ بلا كسور**: يُعرض كما وصل.
 */
export function formatMoney(amount: string | null | undefined, currency?: string) {
  const number = formatAmount(amount, currency);
  return number === "—" || !currency ? number : `${number} ${currencyLabel(currency)}`;
}

/** **الرقمُ وحدَه بخانات عملته** (SPEC §٧٦-ع/٢) — لمواضعَ ترسم العلامةَ بجانبه بخطٍّ آخر (`currencyLabel`). **كانت تنادي
 *  `formatMoney` بلا عملة** فتُكمل ثلاثَ خانات: «20,000.000 د.ج» في المحفظة. والقواعدُ هي هي (أعلاه). */
export function formatAmount(amount: string | null | undefined, currency: string | null | undefined) {
  if (amount === null || amount === undefined || amount === "") return "—";

  const negative = amount.trimStart().startsWith("-");
  const [whole = "0", fraction = ""] = amount.replace("-", "").split(".");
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

/** مسافة للعرض: بالأمتار تحت الكيلومتر، وبكسرٍ واحد فوقه. */
export function formatDistance(km: string | number | null | undefined) {
  if (km === null || km === undefined || km === "") return "—";
  const value = Number(km);
  if (!Number.isFinite(value)) return "—";
  return value < 1 ? tr("{0} م", { 0: Math.round(value * 1000) }) : tr("{0} كم", { 0: value.toFixed(1) });
}

export function formatDuration(minutes: string | number | null | undefined) {
  if (minutes === null || minutes === undefined || minutes === "") return "—";
  const value = Math.round(Number(minutes));
  if (!Number.isFinite(value)) return "—";
  if (value < 60) return countOf(value, MINUTES);
  const hours = Math.floor(value / 60);
  const rest = value % 60;
  return rest ? tr("{0} س {1} د", { 0: hours, 1: rest }) : countOf(hours, HOURS);
}

const DATE_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  dateStyle: "medium",
  timeStyle: "short",
  hourCycle: "h23",
});

export function formatDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return DATE_FORMAT.format(new Date(iso));
}

export function formatTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return digits(new Intl.DateTimeFormat(DISPLAY_LOCALE, { timeStyle: "short", hourCycle: "h23" }).format(new Date(iso)));
}

/** مفتاح عدم تكرار للدفع والتحويل (SPEC القسم 14) — يُولَّد مرةً ويُعاد
 * استعماله في كل محاولةٍ لنفس العملية، فضغطتان لا تدفعان مرتين. */
export function newIdempotencyKey(prefix: string) {
  const random =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${random}`.slice(0, 64);
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** طرحُ مبلغٍ من مبلغ — **بحسابٍ صحيحٍ بلا عائم** (§14).
 *
 * `Number(a) - Number(b)` هو بعينه ما شحن «٨ د.أ» بجانب «٥٫٠٠٠ د.أ» في شاشة
 * الإحالة: المالُ يصل الواجهةَ **نصّاً** لأن `NUMERIC(12,3)` يُسلسَل نصّاً،
 * وتمريرُه عبر عائمٍ يفقد دقّتَه حيث لا يُلاحظ.
 *
 * فيُحسب على **الأجزاء من الألف كأعدادٍ صحيحة**، ويُعاد نصّاً بثلاث خانات —
 * وهي صيغةُ المال في هذا المشروع كلِّه.
 *
 * **وهذا عرضٌ لا قرار**: الخلفيةُ تبقى من يقرّر الكفاية ويرفض ما يتجاوز
 * الرصيد؛ وهذا سطرٌ يقرؤه صاحبُه قبل أن يضغط.
 */
export function subtractMoney(a: string, b: string): string {
  const millis = (value: string): number => {
    const [whole, fraction = ""] = String(value ?? "0").trim().split(".");
    const padded = (fraction + "000").slice(0, 3);
    const sign = whole.startsWith("-") ? -1 : 1;
    return sign * (Math.abs(Number(whole || 0)) * 1000 + Number(padded || 0));
  };
  const result = millis(a) - millis(b);
  const sign = result < 0 ? "-" : "";
  const absolute = Math.abs(result);
  return `${sign}${Math.floor(absolute / 1000)}.${String(absolute % 1000).padStart(3, "0")}`;
}
