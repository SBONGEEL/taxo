/** عميل HTTP واحد لكل نداءات الخلفية.
 *
 * ثلاثة أشياء لا تُكرَّر في كل شاشة، فتسكن هنا:
 *
 * 1. **ترجمة الخطأ**: الخلفية تردّ جسماً موحداً `{code, message}` (انظر
 *    `core/exceptions.py`)، فيرتفع `ApiError` برسالته العربية جاهزةً للعرض —
 *    ولا تخترع الواجهة نصّاً لخطأٍ قالته الخلفية بالعربية أصلاً.
 * 2. **تجديد الجلسة**: توكن الدخول قصير العمر، والتجديد **دورةٌ واحدة**
 *    (`token_service.rotate` يستهلكه، وإعادتُه بعد مهلة السماح تُبطل الجلسة). فطلبٌ يرتدّ 401
 *    يجدّد **مرةً واحدة** ويعيد المحاولة، وطلباتٌ متوازية تتقاسم نفس وعد
 *    التجديد — وإلا أحرق كلٌّ منها رمز الآخر وخرج المستخدم من حسابه.
 * 3. **العنوان**: مسارٌ واحد `/api/v1` في مكانٍ واحد.
 *
 * ومفاتيحُ التخزين مسبوقةٌ بـ`taxo.admin.`: التطبيقات الثلاثة تفتح على نفس
 * المضيف في التطوير، وجلسةٌ تدهس جلسةً تُخرج أحدها من حسابه بلا سبب ظاهر.
 */

import { announce, cacheable, offlineEnabled, recall, remember, wipe as wipeOffline } from "@/lib/offline-cache";
import { clientApp, deviceId, deviceLabel } from "@/lib/device";
import { noteApi } from "@/lib/breadcrumbs";
import { captureRequestId } from "@/lib/request-id";

// **ولا احتياطَ صامتٌ لعنوان** (أربعُ نسخ، 2026-08-26): كان هنا
// `?? "http://127.0.0.1:8001"` — **فبناءٌ نُسي فيه المتغيّرُ ينجح ويُشحن**،
// ويفتح صاحبُ الهاتف تطبيقاً يخاطب **هاتفَه نفسَه**. وهي بعينها العلّةُ التي
// أوقفت `POSTGRES_PASSWORD:?` عن الاحتياط: **قيمةٌ افتراضيةٌ لشيءٍ يقرّر إلى
// أين تذهب البيانات ليست تسهيلاً، بل عطبٌ مؤجَّل.**
//
// **والوقوفُ صريحٌ عند أوّل نداء** لا عند البناء وحدَه: `check:target` يمنع
// البناءَ بلا هدف، وهذا يمنع حزمةً أفلتت منه من أن تعمل صامتةً.
const RAW_BASE = import.meta.env.VITE_API_BASE_URL;
if (!RAW_BASE) {
  throw new Error(
    "VITE_API_BASE_URL غيرُ مضبوط — بُنيت هذه الحزمةُ بلا عنوانِ خلفية. " +
      "تُبنى بـ: TAXO_CHANNEL=<public|test> node tools/build-channel.mjs <app>",
  );
}
const BASE_URL = RAW_BASE.replace(/\/$/, "");

export const API_PREFIX = "/api/v1";
export const API_URL = `${BASE_URL}${API_PREFIX}`;

const ACCESS_KEY = "taxo.admin.access_token";
const REFRESH_KEY = "taxo.admin.refresh_token";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfter?: number,
    /** حقولٌ إضافية يحملها جسمُ الخطأ — مثل `fallback_channel` (12-هـ).
     *
     * `AppError.extra` في الخلفية يُدمج في الجسم، وهو ما يجعل الرفضَ ذا مخرج:
     * «تعذّر إرسال رمز واتساب» + القناةُ التالية = زرٌّ يُرسم، بدل رسالةٍ لا
     * تفعل شيئاً.
     */
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** قيمةٌ نصّية من حقولِ الخطأ الإضافية، أو `null`. */
  field(key: string): string | null {
    const value = this.extra[key];
    return typeof value === "string" ? value : null;
  }
}

// ------------------------------------------------------------ التخزين

export const tokens = {
  access: () => localStorage.getItem(ACCESS_KEY),
  refresh: () => localStorage.getItem(REFRESH_KEY),
  save(pair: { access_token: string; refresh_token: string }) {
    localStorage.setItem(ACCESS_KEY, pair.access_token);
    localStorage.setItem(REFRESH_KEY, pair.refresh_token);
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    // **والذاكرةُ دون اتّصال معها** (البند ١، ٠٨/١٢) — جلسةٌ انتهت لا تترك قوائمَها على الهاتف
    void wipeOffline();
  },
};

/** يُستدعى حين يسقط التجديد — تلتقطه طبقة الجلسة فتعيد المستخدم للدخول. */
let onSessionLost: () => void = () => {};
export function setSessionLostHandler(handler: () => void) {
  onSessionLost = handler;
}

/** يُستدعى حين تردّ الخلفية `totp_enrollment_required` (SPEC §14.1، 12-د).
 *
 * الإلزامُ يسري على جلسةٍ قائمة لحظةَ إشعاله — الحارسُ في الخلفية يقرأ الصفَّ
 * في كل طلب — فقد يرتدّ **أيُّ** نداءٍ في أيّ شاشة. ولو تُرك لكل شاشة أن
 * تترجمه بنفسها لرأى المشرفُ خطأً أحمر في كل بطاقة بدل بابٍ يفتح: مكانُه هنا،
 * فتقوده طبقةُ الجلسة إلى شاشة الأمان مرةً واحدة.
 */
let onEnrollmentRequired: () => void = () => {};
export function setEnrollmentRequiredHandler(handler: () => void) {
  onEnrollmentRequired = handler;
}

/** يُستدعى حين تردّ الخلفية `password_change_required` (SPEC §٧٦-م/٢) — **بعينِ منطق إلزام العامل**: أيُّ نداءٍ قد يرتدّ به،
 *  فيُرفع علمٌ واحدٌ يقود إلى شاشة التغيير بدل خطأٍ أحمرَ في كلِّ بطاقة. */
let onPasswordChangeRequired: () => void = () => {};
export function setPasswordChangeRequiredHandler(handler: () => void) {
  onPasswordChangeRequired = handler;
}

// ------------------------------------------------------------ التجديد

let refreshing: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  const token = tokens.refresh();
  if (!token) return false;

  let response: Response;
  try {
    response = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept-Language": PANEL_LANGUAGE },
      body: JSON.stringify({ refresh_token: token }),
    });
  } catch (error) {
    // **انقطاعُ الشبكة ليس حكماً على الجلسة** (SPEC §60) — يُرفع خطأَ شبكةٍ
    // كأيِّ نداء، والرمزُ باقٍ لمحاولةٍ تالية
    throw networkError(error);
  }

  // **`401` وحدَه حكمٌ على الجلسة** (SPEC §60، قرارُ المالك ٢٠٢٦-١٠-٠٤): الدخولُ
  // يبقى حتى يخرج صاحبُه، واللوحةُ منها. وكان أيُّ ردٍّ غيرِ ناجحٍ يمحو الرمز —
  // **فخادمٌ يُعاد تشغيلُه (`502`/`503`) كان يُخرج كلَّ تبويبٍ جدّد في تلك
  // الدقيقة**. فما عدا `401` عطبٌ عابرٌ يُقال ولا يمحو شيئاً.
  if (response.status === 401) {
    tokens.clear();
    return false;
  }
  if (!response.ok) throw await toError(response);
  tokens.save(await response.json());
  return true;
}

/** التجديد **مرةً واحدة مهما تزامنت الطلبات**: الرمز يُستهلك عند أول دورة. */
function refreshOnce(): Promise<boolean> {
  refreshing ??= refreshSession().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

// ------------------------------------------------- أخطاء الشبكة الأربعة

/** **مهلةٌ لكل صنفِ مسار، لا مهلةٌ واحدةٌ من أبطئها.**
 *
 * مهلةٌ موحّدةٌ على أبطأ مسار تترك شاشةَ «اقبل الطلب» تدور دقيقةً على شبكةٍ
 * ساقطة — والكبتنُ ينتظر عدّاداً مدّتُه عشرون ثانية. فالتصنيفُ ليس تنظيماً:
 * قيمةُ المهلة هي **كم يصبر المستخدمُ قبل أن يُقال له ماذا يفعل**.
 *
 * **وكلُّ رقمٍ مشتقٌّ من سقف الخادم لمساره** — لا من تقدير. والقاعدة: مهلةُ
 * العميل **تتجاوز** سقفَ الخادم؛ وإلا قطعنا طلباً سيُجيب عنه الخادمُ فعلاً،
 * فيعيد صاحبُه الإرسال على عمليةٍ تمّت.
 *
 * | الصنف | ما قِيس (محلياً) | سقفُ الخادم | المهلة |
 * |---|---|---|---|
 * | تفاعلٌ لحظيّ (قاعدةُ بيانات فقط) | ٦–٥١ مللي | لا نداءَ خارجيّ | **١٥ث** |
 * | مسارٌ بنداء مزوّد (تقدير/إعادة توجيه) | ١٩٩–٨٤٩ مللي | ١٠ث (`directions`) | **٢٠ث** |
 * | إرسالُ رمز | ٠٫٧٤–٣٫٥ث | ٤٥ث (`15 + 30`) | **٥٠ث** |
 *
 * والرفعُ **بلا مهلة** — ومعه زرُّ إلغاءٍ ومؤشرُ تقدّم: ملفٌّ كبيرٌ على شبكةٍ
 * بطيئة يتجاوز أيَّ رقمٍ وهو ناجح، فالمخرجُ بيد صاحبه لا بيد عدّاد.
 */
const TIMEOUT_INTERACTIVE_MS = 15_000;
const TIMEOUT_PROVIDER_MS = 20_000;
const TIMEOUT_OTP_MS = 50_000;

/** المساراتُ التي تخرج عن صنف التفاعل اللحظي — وما عداها لحظيّ. */
function timeoutFor(path: string): number {
  if (path === "/auth/challenge" || path === "/auth/password-reset/challenge") {
    return TIMEOUT_OTP_MS;
  }
  if (path === "/rides/estimate" || path.endsWith("/reroute")) {
    return TIMEOUT_PROVIDER_MS;
  }
  return TIMEOUT_INTERACTIVE_MS;
}

/** **أربعةُ أخطاءٍ لا «خطأٌ مجهول»** (SPEC ١٧.٦).
 *
 * والفرقُ بينها فرقٌ في **ما يفعله القارئ**: «لا اتصال» يجعله يفحص شبكته،
 * و«الخادم لا يستجيب» يجعله ينتظر — ورسالةٌ واحدةٌ لهما تُرسل نصفَ الناس
 * يفحصون ما ليس معطوباً.
 */
function networkError(error: unknown): ApiError {
  if ((error as Error)?.name === "TimeoutError" || (error as Error)?.name === "AbortError") {
    return new ApiError(
      0,
      "network_timeout",
      "الخادم لا يستجيب — انتهت المهلة. أعد المحاولة",
    );
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return new ApiError(
      0,
      "network_offline",
      "لا اتصال بالإنترنت — تحقّق من شبكتك ثم أعد المحاولة",
    );
  }
  return new ApiError(
    0,
    "network_unreachable",
    "تعذّر الوصول إلى الخادم — أعد المحاولة بعد قليل",
  );
}

/** ردٌّ وصل ولم يُقرأ: حالةٌ رابعةٌ غيرُ الثلاث — الخادمُ حيٌّ وجوابُه ليس ما نتوقع. */
function unexpectedResponse(): ApiError {
  return new ApiError(
    0,
    "network_unexpected",
    "ردٌّ غير متوقَّع من الخادم — أعد المحاولة",
  );
}

/** يجمع مهلةَ المسار مع إلغاءِ المستدعي إن وُجد. */
function withTimeout(path: string, signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutFor(path));
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

// ------------------------------------------------------------ الطلب

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** مسارٌ عام لا يحمل توكناً (`/config`، `/auth/*`). */
  anonymous?: boolean;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const url = new URL(`${API_URL}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== "")
      url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function toError(response: Response): Promise<ApiError> {
  let code = "http_error";
  let message = "تعذّر الاتصال بالخادم";
  try {
    const body = await response.json();
    code = body.code ?? code;
    // **`message` وحدَه** — عقدُ الأخطاء (SPEC القسم ١٥): كلُّ خطأٍ من الخلفية
    // يحمل `code` و`message` عربيةً جاهزةً للعرض، و`field` حين يخصّ حقلاً.
    //
    // وكان الاسمُ `detail`، فصادم اسمَ FastAPI نفسِه في الـ422 حيث تكون قيمتُه
    // **مصفوفةَ أخطاءٍ** لا نصّاً — فيُمرَّر كائنٌ إلى `Error` ويقرأ المستخدمُ
    // `[object Object]`. اسمٌ واحدٌ لمعنيين هو العطبُ نفسُه، لا تسميتُه.
    //
    // **ولا احتياطَ على `detail`**: احتياطٌ كهذا يُبقي الشكلَ القديم يعمل، فلا
    // يُكتشف مسارٌ نُسي — وقاعدةُ «لا شكلَ ثانٍ ولا استثناء» تُحرَس بالكسر.
    message = body.message ?? message;
    return new ApiError(response.status, code, message, body.retry_after, body);
  } catch {
    return new ApiError(response.status, code, message);
  }
}

const PANEL_LANGUAGE = "ar"; async function send<T>(
  path: string,
  options: RequestOptions,
  retry: boolean,
): Promise<T> {
  // **جهازُ الطلب** (تطبيقُ المشرف ٠٧/١٢، البند ٥): يُكتب على الجلسة حين تُفتح، فتعرضها «أجهزةُ الموظّفين» باسمها وتُلغى من هناك
  const headers: Record<string, string> = {
    "Accept-Language": PANEL_LANGUAGE,
    "X-Device-Id": deviceId(),
    "X-Client-App": clientApp(),
    "X-Device-Label": deviceLabel(),
  };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  const access = tokens.access();
  if (!options.anonymous && access) headers.Authorization = `Bearer ${access}`;

  // **ذاكرةُ دون اتّصال** (تطبيقُ المشرف، البند ١، ٠٨/١٢): قراءةٌ تُحفظ إذا نجحت، وتُقرأ محفوظةً **إذا سقطت الشبكةُ وحدَها**
  const offlineKey =
    (options.method ?? "GET") === "GET" && (!options.anonymous || path === "/config") && offlineEnabled() && cacheable(path)
      ? buildUrl(path, options.query).slice(API_URL.length)
      : null;

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: withTimeout(path, options.signal),
    });
  } catch (error) {
    // إلغاءٌ من المستدعي (تبديلُ شاشة) ليس خطأً يُعرض
    if ((error as Error).name === "AbortError" && options.signal?.aborted) {
      throw error;
    }
    if (offlineKey) {
      const saved = await recall<T>(offlineKey);
      if (saved) {
        announce(saved.savedAt);
        return saved.data;
      }
    }
    throw networkError(error);
  }

  // **الخيطُ إلى سطر الخلفية** (المرحلة صفر): يُلتقط من كلِّ ردّ،
  // فحين يسقط شيءٌ بعده يحمل التقريرُ رقماً يُبحث به في السجل.
  captureRequestId(response.headers.get("x-request-id"));
  // **فُتاتٌ من الموضع نفسِه** (٢٠٢٦-٠٩-٢١): الفعلُ وقالبُ المسار والحالة —
  // **و`path` هنا بلا استعلام** لأن `buildUrl` يركّب `query` على حدة، فلا
  // يمرّ مُعرِّفٌ في سلسلةِ استعلامٍ من حيث لا يُحتسب.
  noteApi(options.method ?? "GET", path, response.status);

  if (response.status === 401 && retry && !options.anonymous) {
    if (await refreshOnce()) return send<T>(path, options, false);
    tokens.clear();
    onSessionLost();
  }

  if (!response.ok) {
    const error = await toError(response);
    if (error.code === "totp_enrollment_required") onEnrollmentRequired();
    if (error.code === "password_change_required") onPasswordChangeRequired();
    throw error;
  }
  if (response.status === 204) return undefined as T;
  let data: T;
  try {
    data = (await response.json()) as T;
  } catch {
    throw unexpectedResponse();
  }
  const total = response.headers.get("x-total-count");
  if (total !== null && typeof data === "object" && data !== null) TOTALS.set(data, Number(total));
  if (offlineEnabled()) announce(null);
  if (offlineKey) void remember(offlineKey, data);
  return data;
}

export function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  return send<T>(path, options, true);
}

/** رفعُ ملفٍ واحد بـ`multipart`.
 *
 * خارج `request` عمداً: ذاك يضع `Content-Type: application/json` ويُسلسِل
 * الجسم، وكلاهما يفسد الرفع — حدُّ الأجزاء (boundary) يكتبه المتصفح ولا
 * يجوز أن نكتبه نحن. ولا يشارك التجديد التلقائي لأن الملف لا يُقرأ مرتين:
 * توكنٌ منتهٍ هنا يعني إعادةَ الرفع لا إعادةَ الطلب صامتةً.
 */
export interface UploadOptions {
  /** نسبةُ ما رُفع (٠–١٠٠) — تُستدعى مراراً أثناء الرفع. */
  onProgress?: (percent: number) => void;
  /** إلغاءٌ بيد المستخدم. */
  signal?: AbortSignal;
}

export async function upload<T>(
  path: string,
  file: File,
  options: UploadOptions = {},
): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  const access = tokens.access();

  // **`XMLHttpRequest` لا `fetch`، ولسببٍ واحدٍ لا بديلَ عنه**: `fetch` **لا
  // يبلّغ عن تقدّم الرفع** إطلاقاً (لا حدثَ ولا تيّار)، فمن يرفع صورةً على
  // شبكةٍ بطيئة يرى شاشةً واقفةً لا يدري أتتقدّم أم ماتت. و`XHR` وحدَه يملك
  // `upload.onprogress`.
  //
  // **ولا مهلةَ عليه** — ومعه مخرجان بدلَها: نسبةٌ تُطمئن، وزرُّ إلغاءٍ يقطع.
  // ملفٌّ كبيرٌ على شبكةٍ بطيئة يتجاوز أيَّ مهلةٍ معقولة **وهو ناجح**، وقطعُه
  // بعدّادٍ يعيد الرفعَ من أوّله بلا سبب. **وشاشةٌ بلا مخرجٍ هي العطبُ نفسُه
  // الذي يُصلحه عقدُ الأخطاء**، فالمخرجُ بيد صاحبها لا بيد عدّاد.
  return new Promise<T>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", `${API_URL}${path}`);
    if (access) request.setRequestHeader("Authorization", `Bearer ${access}`); request.setRequestHeader("Accept-Language", PANEL_LANGUAGE);

    // **كاشفُ الركود** — والإلغاءُ وحدَه لا يغني عنه: الإلغاءُ يعالج من قرّر
    // التوقّف، والركودُ يعالج **وصلةً ماتت صامتة**. مقبسٌ يسقط أثناء الرفع لا
    // يُطلق `onerror` بالضرورة: الـTCP يعيد الإرسالَ في صمتٍ دقائقَ قبل أن
    // يستسلم، فيقف الشريطُ عند ٤٧٪ بلا حدثٍ ولا رسالة — وهي الشاشةُ بلا مخرجٍ
    // التي يوجد هذا العقدُ لإزالتها.
    //
    // **والمدّةُ مقيسةٌ لا مقدَّرة** (2026-08-18، Edge حقيقي عبر CDP على نفس
    // المسار): أكبرُ فجوةٍ بين حدثين كانت **١٢٢ مللي** على localhost،
    // و**٤٣٣ مللي** على ٥٠ك.ب/ث، و**١٤٤٠ مللي** على ١٢ك.ب/ث — أي على وصلةٍ
    // بالكاد صالحةٍ للاستعمال (٥٠٦ك.ب في ٤٣ ثانية). فعشرون ثانيةً نحوُ
    // **أربعةَ عشرَ ضعفَ** أسوأِ فجوةٍ مقيسة: لا تشتعل على رفعٍ بطيءٍ حيّ،
    // وتسبق استسلامَ الـTCP (دقائق) بكثير.
    const STALL_MS = 20_000;
    let stalled = false;
    let stallTimer: ReturnType<typeof setTimeout> | undefined;

    const armStall = () => {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        stalled = true;
        request.abort();
      }, STALL_MS);
    };

    request.upload.onprogress = (event) => {
      armStall();
      if (!event.lengthComputable) return;
      options.onProgress?.(Math.round((event.loaded / event.total) * 100));
    };

    const abort = () => request.abort();
    options.signal?.addEventListener("abort", abort, { once: true });
    const done = () => {
      clearTimeout(stallTimer);
      options.signal?.removeEventListener("abort", abort);
    };

    // **الإلغاءُ ليس خطأً يُعرض**: صاحبُه يعرف أنه ألغى، ورسالةٌ حمراءُ بعده
    // تجعله يظنّ أن شيئاً انكسر. فيُرمى `AbortError` كما يرميه `fetch`،
    // فتعرفه الشاشاتُ بالاسم نفسِه ولا تعرض له شيئاً.
    request.onabort = () => {
      done();
      // **يُفرَّق القطعان**: قطعُ الركود عطبٌ يُعرض ومعه إعادةُ المحاولة، وقطعُ
      // المستخدم قرارُه هو فلا يُعرض له شيء. وهما يمرّان بنفس الحدث.
      if (stalled) {
        reject(
          new ApiError(
            0,
            "network_timeout",
            "توقّف الرفع — انقطع الاتصال. أعد المحاولة",
          ),
        );
        return;
      }
      reject(new DOMException("أُلغي الرفع", "AbortError"));
    };
    request.onerror = () => {
      done();
      reject(networkError(new Error("upload failed")));
    };
    // **`ontimeout` صريحةٌ ولو لم نضبط `xhr.timeout`**: قيمتُها الافتراضية صفرٌ
    // (بلا مهلة)، لكنّ معالجاً غائباً يعني أن ضبطَ المهلة يوماً يُسقط الوعدَ
    // بلا رفضٍ ولا حلّ — فيبقى المستخدمُ أمام شريطٍ لا ينتهي.
    request.ontimeout = () => {
      done();
      reject(
        new ApiError(0, "network_timeout", "انتهت مهلة الرفع — أعد المحاولة"),
      );
    };
    request.onload = () => {
      done();
      if (request.status >= 200 && request.status < 300) {
        try {
          resolve(JSON.parse(request.responseText) as T);
        } catch {
          reject(unexpectedResponse());
        }
        return;
      }
      // نفسُ عقد الأخطاء: `code` و`message` عربيةً — لا نصَّ خامٍ من الخادم
      let body: Record<string, unknown> = {};
      try {
        body = JSON.parse(request.responseText) as Record<string, unknown>;
      } catch {
        /* ردٌّ غيرُ مقروء — تُستعمل الحالةُ وحدَها */
      }
      reject(
        new ApiError(
          request.status,
          String(body.code ?? "http_error"),
          String(body.message ?? "تعذّر رفع الملف — أعد المحاولة"),
          undefined,
          body,
        ),
      );
    };

    armStall();
    request.send(form);
  });
}

/** العددُ الحقيقيُّ لما طابق (`X-Total-Count`) — معلَّقاً بالردّ نفسِه */
const TOTALS = new WeakMap<object, number>();

/** **صفحةٌ تعرف ما بعدها** (أمرُ المالك ٣٠/١٢، رابعاً: «كلُّ القوائم تظهر كاملةً بالعدد الحقيقي») — معلَّقةٌ بمصفوفة الصفحة الأولى، فالشاشةُ
 *  تضع الصفوفَ كما كانت و`Table` (أو `useMore`) يكمل الباقيَ من الباب نفسِه بمرشّحاته. */
export interface PageInfo<T> {
  /** الطلبُ نفسُه بمرشّحاته — تجديدٌ صامتٌ للصفحة الأولى لا يُضيّع ما حُمّل بعدها */
  key: string;
  total: number | null;
  size: number;
  load: (offset: number) => Promise<T[]>;
}
const PAGES = new WeakMap<object, PageInfo<unknown>>();
export const pageOf = <T>(rows: T[]): PageInfo<T> | null => (PAGES.get(rows) as PageInfo<T> | undefined) ?? null;
const PAGE_SIZE = 100;

async function firstPage<T, R = T[]>(path: string, query: RequestOptions["query"], rowsOf: (body: R) => T[], totalIn?: (body: R) => number): Promise<R> {
  const { limit, offset, ...filters } = (query ?? {}) as Record<string, string | number | boolean | undefined>;
  const size = typeof limit === "number" ? limit : PAGE_SIZE;
  const at = (start: number) => request<R>(path, { method: "GET", query: { ...filters, limit: size, offset: start } });
  const body = await at(typeof offset === "number" ? offset : 0);
  PAGES.set(rowsOf(body), {
    key: buildUrl(path, { ...filters, limit: size }),
    total: totalIn ? totalIn(body) : (TOTALS.get(body as object) ?? null),
    size,
    load: async (start) => rowsOf(await at(start)),
  });
  return body;
}

export const api = {
  /** قائمةٌ تكتمل بالتمرير — انظر `PageInfo` */
  list: <T>(path: string, options: { query?: RequestOptions["query"] } = {}) => firstPage<T>(path, options.query, (rows) => rows),
  /** ومثلُها لبابٍ يردّ `{items, total}` */
  pagedItems: <T, R extends { items: T[]; total: number }>(path: string, options: { query?: RequestOptions["query"] } = {}) =>
    firstPage<T, R>(path, options.query, (body) => body.items, (body) => body.total),
  get: <T>(
    path: string,
    options: Omit<RequestOptions, "method" | "body"> = {},
  ) => request<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options: RequestOptions = {}) =>
    request<T>(path, { ...options, method: "POST", body }),
  put: <T>(path: string, body?: unknown, options: RequestOptions = {}) =>
    request<T>(path, { ...options, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, options: RequestOptions = {}) =>
    request<T>(path, { ...options, method: "PATCH", body }),
  // **بجسمٍ**: إطفاءُ التحقق الثنائي يطلب رمزاً حاضراً (SPEC §14.1)، ورمزٌ في
  // مسار URL يسكن سجلَّ الوصول وسِجلَّ المتصفح — وهو بيانُ اعتمادٍ لا مُعرّف
  del: <T>(path: string, options: RequestOptions = {}) =>
    request<T>(path, { ...options, method: "DELETE" }),
};
