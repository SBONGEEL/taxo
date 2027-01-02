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
 * ومفاتيحُ التخزين مسبوقةٌ بـ`taxo.driver.`: التطبيقان قد يفتحان على نفس
 * المضيف في التطوير، وجلسةٌ تدهس جلسةً تُخرج أحدهما من حسابه بلا سبب ظاهر.
 */

import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { demoPatchConfig, demoRequest } from "@/demo/engine";
import { demoActive, guestToken } from "@/demo/mode";
import { noteApi } from "@/lib/breadcrumbs";
import { captureRequestId } from "@/lib/request-id"; import { language, tr } from "@/lib/i18n";
import { isEdgeDown, setConnection } from "@/lib/connection";

/** **أصلُ الخلفية** — يُصدَّر لأن رسمات المركبات ملفاتٌ تخدمها الخلفيةُ لا
 *  الحزمة: في الإنتاج التطبيقُ على `driver.tajora.ly` والخلفيةُ على
 *  `api.tajora.ly`، فمسارٌ نسبيٌّ يُبنى على أصل الصفحة يقع على موقعٍ لا صورةَ
 *  فيه. والبناءُ في مكانٍ واحد (`lib/skins.ts::skinAssetUrl`) لا في كل بطاقة. */
export // **ولا احتياطَ صامتٌ لعنوان** (أربعُ نسخ، 2026-08-26): كان هنا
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
    tr("VITE_API_BASE_URL غيرُ مضبوط — بُنيت هذه الحزمةُ بلا عنوانِ خلفية. ") +
      tr("تُبنى بـ: TAXO_CHANNEL=<public|test> node tools/build-channel.mjs <app>"),
  );
}
export const BASE_URL = RAW_BASE.replace(/\/$/, "");

export const API_PREFIX = "/api/v1";
export const API_URL = `${BASE_URL}${API_PREFIX}`;
export const WS_URL = `${API_URL.replace(/^http/, "ws")}/ws`;

/** **نسخةُ التطبيق مع كلِّ نداء** (أمرُ المالك ٢/١/٢٠٢٧، SPEC §١٩٦ و§١٩٨) — كالراكب: من حدّث للتوّ يعرفه الخادمُ من أوّل طلب، فلا يُقال
 *  له «حدّث تطبيقك» حين يبدأ الاستقبال. **والمتصفّحُ والآيفون يُخدمان من عندنا** فلا رقمَ لهما. */
const clientVersion: Record<string, string> = {};
if (Capacitor.isNativePlatform()) {
  void App.getInfo()
    .then(({ build, version }) => {
      clientVersion["X-Client-Build"] = build;
      clientVersion["X-Client-Code"] = /(\d{4,})$/.exec(version)?.[1] ?? build;
    })
    .catch(() => undefined);
}

const ACCESS_KEY = "taxo.driver.access_token";
const REFRESH_KEY = "taxo.driver.refresh_token";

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

/** **رمزُ التجديد في الذاكرة ما دام التطبيقُ حيّاً** — ومن ورائه **بيتٌ واحدٌ على القرص لا يتبع البصمة** (أمرُ المالك
 * ٢٠٢٦-١١-٠٢، SPEC §60-ج): على الجهاز المخزنُ الآمن، وفي المتصفّح `localStorage`. انظر `lib/biometric.ts`.
 *
 * **وكان البيتُ يتبع تفضيلَ البصمة** — مشتعلةٌ ⇒ المخزنُ الآمن وحدَه ولا يُقرأ إلا بالإصبع. **فكلُّ إقلاعٍ باردٍ بعد نصف ساعة**
 * وجد الذاكرةَ فارغةً و«لا رمز» ⇒ شاشةُ الدخول — **وهو «التطبيقُ يخرجني» بعينه**.
 */
let liveRefresh: string | null = null;

/** **بيتُ الجهاز** — يُحقن من `lib/biometric` (**حقنٌ لا استيراد**: `client` طبقةٌ تحت الملحقات، واستيرادُ الأعلى من الأسفل
 *  يصنع حلقةً ويجعل الملحقَ يُحمَّل في المتصفّح بلا داعٍ). والافتراضُ «لا جهاز»: **بلا حقنٍ يعمل التطبيقُ كما في المتصفّح**. */
interface RefreshStore {
  native: boolean;
  load: (fromLocalStorage: string | null) => Promise<string | null>;
  save: (token: string) => Promise<void>;
  clear: () => Promise<void>;
}
let store: RefreshStore = {
  native: false,
  load: async () => null,
  save: async () => undefined,
  clear: async () => undefined,
};
export function setRefreshStore(next: RefreshStore) {
  store = next;
}

/** **جسرٌ يُحقن من طبقة الجلسة** — و`client.ts` لا يعرف Capacitor ولا يستوردها.
 *
 * **والسببُ بنيويّ**: هذا الملفُّ يعمل في المتصفّح كما يعمل في الغلاف، **واستيرادُ
 * جسرٍ أصليٍّ هنا يجعل كلَّ صفحةِ ويبٍ تحمله**. فالحقنُ من الخارج كما
 * `setRefreshStore` قبله — بيتٌ واحدٌ للنمط.
 */
let nativeSession: (accessToken: string | null) => void = () => {};

export function setNativeSessionWriter(
  fn: (accessToken: string | null) => void,
) {
  nativeSession = fn;
}

let hydrated: Promise<void> | null = null;

/** **يُقرأ بيتُ الجهاز قبل أن يُحكم بخروج أحد** — يناديه الإقلاعُ (`lib/session`) مرّةً، وما بعده من الذاكرة. */
export function hydrateTokens(): Promise<void> {
  hydrated ??= (async () => {
    if (!store.native) return;
    const held = await store.load(localStorage.getItem(REFRESH_KEY));
    // **لا نسخةَ ثانيةً في `localStorage`** — ما نُقل منه يُنزع
    localStorage.removeItem(REFRESH_KEY);
    liveRefresh ??= held;
  })();
  return hydrated;
}

export const tokens = {
  access: () => localStorage.getItem(ACCESS_KEY),
  /** **في المتصفّح المشتركُ أوّلاً** (SPEC §60): تبويبان يتقاسمان `localStorage` ولكلٍّ ذاكرتُه، فمن دوّر الرمزَ في أحدهما ترك
   *  الآخرَ بنسخةٍ مستهلَكة. **وعلى الجهاز الذاكرةُ** — مملوءةً من المخزن الآمن عند الإقلاع (`hydrateTokens`). */
  refresh: () => (store.native ? null : localStorage.getItem(REFRESH_KEY)) ?? liveRefresh,
  /** **دخولٌ جديد** — رمزُ الوصول فوراً فتمضي النداءاتُ بعده، والتجديدُ إلى بيته بلا انتظار: جلسةٌ وُلدت للتوّ لا سابقَ لها يُخشى عليه. */
  save(pair: { access_token: string; refresh_token: string }) {
    liveRefresh = pair.refresh_token;
    localStorage.setItem(ACCESS_KEY, pair.access_token);
    if (store.native) {
      localStorage.removeItem(REFRESH_KEY);
      void store.save(pair.refresh_token);
    } else {
      localStorage.setItem(REFRESH_KEY, pair.refresh_token);
    }
    // **والأسطحُ الأصليّةُ تحتاج رمزَ الوصول لتقبل بنفسها**: شاشةُ ملء
    // الشاشة تقبل والتطبيقُ مقتولٌ والقفلُ مغلق — **ورمزٌ محفوظٌ منذ ساعةٍ
    // يجعل «اقبل» يسقط بصمت**. فيُحدَّث مع كلِّ تجديد.
    nativeSession(pair.access_token);
  },
  /** **تدويرٌ** — التجديدُ يُكتب في بيته **قبل** رمز الوصول.
   *
   * **والترتيبُ هو الإصلاح** (قِيس ٢٠٢٦-١١-٠٢): تطبيقٌ قُتل بين الكتابتين وفي يده رمزُ وصولٍ جديدٌ ورمزُ تجديدٍ قديم — فيستعمل
   * الأوّلَ ثمّ يقدّم الثاني بعد ساعات، **والخادمُ يقرأ «الحاليُّ وصل صاحبَه ثمّ عاد السابق» سرقةً** ويُبطل الجلسة. وبالترتيب
   * المعكوس يبقى القديمُ مع رمزِ وصولٍ قديم، **فلا يُستعمل الحاليُّ قبل أن يُحفظ**. */
  async saveRotated(pair: { access_token: string; refresh_token: string }) {
    liveRefresh = pair.refresh_token;
    if (store.native) await store.save(pair.refresh_token);
    else localStorage.setItem(REFRESH_KEY, pair.refresh_token);
    localStorage.setItem(ACCESS_KEY, pair.access_token);
    nativeSession(pair.access_token);
  },
  clear() {
    liveRefresh = null;
    localStorage.removeItem(ACCESS_KEY);
    localStorage.removeItem(REFRESH_KEY);
    if (store.native) void store.clear();
    // **ويُمحى ما عند الأصليّ معه** — رمزٌ باقٍ بعد الخروج بابٌ مفتوح
    nativeSession(null);
  },
};

/** يُستدعى حين يسقط التجديد — تلتقطه طبقة الجلسة فتعيد المستخدم للدخول. */
let onSessionLost: (serverRejected: boolean) => void = () => {};
export function setSessionLostHandler(handler: (serverRejected: boolean) => void) {
  onSessionLost = handler;
}

// ------------------------------------------------------------ التجديد

let refreshing: Promise<boolean> | null = null;

/** **هل رفض الخادمُ رمزاً قدّمناه فعلاً؟** — أم لم يكن لدينا ما نقدّمه؟ والفرقُ يقرّر ما يقوله الخروجُ، **ولا يمحو بيانَ
 * البصمة في أيٍّ منهما**: رمزٌ رُفض لا يعني أن الجهازَ لم يعد صاحبَه (SPEC §60-ج).
 */
let serverRejectedToken = false;

async function refreshSession(): Promise<boolean> {
  await hydrateTokens();
  const token = tokens.refresh();
  if (!token) {
    serverRejectedToken = false;
    return false;
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept-Language": language },
      body: JSON.stringify({ refresh_token: token }),
    });
  } catch (error) {
    // **انقطاعُ الشبكة ليس حكماً على الجلسة** (SPEC §60) — يُرفع خطأَ شبكةٍ
    // كأيِّ نداء، والرمزُ باقٍ لمحاولةٍ تالية
    throw networkError(error);
  }

  // **`401` وحدَه حكمٌ على الجلسة** (SPEC §60، قرارُ المالك ٢٠٢٦-١٠-٠٤): الدخولُ
  // يبقى حتى يخرج صاحبُه. وكان أيُّ ردٍّ غيرِ ناجحٍ يمحو الرمز — **فخادمٌ يُعاد
  // تشغيلُه (`502`/`503`) كان يُخرج كلَّ من جدّد في تلك الدقيقة**. فما عدا `401`
  // عطبٌ عابرٌ يُقال ولا يمحو شيئاً.
  if (response.status === 401) {
    // **هنا وحدَه قال الخادمُ «لم تعد صالحة»** — رمزٌ قُدِّم فرُفض
    serverRejectedToken = true;
    tokens.clear();
    return false;
  }
  if (!response.ok) throw await toError(response);
  await tokens.saveRotated(await response.json());
  return true;
}

/** **بابُ التجديد نفسُه لمسار البصمة** — ولا نداءَ ثانٍ إلى `/auth/refresh`.
 *
 * **ولمَ لا نداءٌ خاصٌّ بالبصمة**: نسخةٌ ثانيةٌ من منطق التجديد تعني موضعين
 * يكتبان الرمزَ المُدوَّر، ويوماً يُصلَح أحدُهما — وهو بابان ينشران الشيءَ
 * نفسَه. **والفتحُ يضع الرمزَ في الذاكرة ثمّ يمرّ من هنا كأيِّ تجديد.**
 */
export function refreshNow(): Promise<boolean> {
  return refreshOnce();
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
  // **كلُّ بابٍ ينتهي بـ`/challenge` يُرسل رمزاً** (حادثةُ ٠٩/١٢): `/auth/login/otp/challenge` بقي على مهلة الـ١٥ث فقرأ
  // التطبيقُ انتظارَ واتساب «اتصالاً ضعيفاً» — والقاعدةُ باللاحقة لا بقائمةٍ تُنسى أوّلَ بابٍ يُضاف (`tools/check-otp-timeout.mjs`)
  if (path.endsWith("/challenge")) {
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
    // **مهلةٌ انتهت والشبكةُ قائمة = اتصالٌ ضعيف** (البند ٥، ٢٠٢٦-١١-٠٦) — لا «الخادم لا يستجيب»: الخادمُ الساقطُ تقوله الحافّةُ بردّها
    setConnection(typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "weak");
    return new ApiError(
      0,
      "network_timeout",
      tr("اتصالك بالإنترنت ضعيف أو غير مستقر — نعيد المحاولة تلقائياً"),
    );
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    setConnection("offline");
    return new ApiError(0, "network_offline", tr("لا يوجد اتصال بالإنترنت"));
  }
  setConnection("weak");
  return new ApiError(
    0,
    "network_unreachable",
    tr("اتصالك بالإنترنت ضعيف أو غير مستقر — نعيد المحاولة تلقائياً"),
  );
}

/** ردٌّ وصل ولم يُقرأ: حالةٌ رابعةٌ غيرُ الثلاث — الخادمُ حيٌّ وجوابُه ليس ما نتوقع. */
function unexpectedResponse(): ApiError {
  return new ApiError(
    0,
    "network_unexpected",
    tr("ردٌّ غير متوقَّع من الخادم — أعد المحاولة"),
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
  /** **بايتاتٌ لا JSON**: صورةُ الراكب (البند ٥٢) تمرّ بنفس المسار فتأخذ
   *  تجديدَ التوكن ومعالجةَ الخطأ وعنوانَ الخادم من مكانٍ واحد. ومسارٌ ثانٍ
   *  لها كان سيعيد كتابة الأربعة ثم يفترق عنها أوّلَ تعديل. */
  raw?: boolean;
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
  let message = tr("تعذّر الاتصال بالخادم");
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

async function send<T>(
  path: string,
  options: RequestOptions,
  retry: boolean,
): Promise<T> {
  // **وضعُ الضيف** (SPEC §٧٦-ن/٢): كلُّ نداءٍ يُجاب من محرّك العرض في الهاتف — **ولا شيءَ يبلغ الخادمَ إلا قراءاتٌ عامّة**؛ فلا
  // راكبَ ولا رحلةَ ولا مالَ ولا موقعَ يُبثّ. **والمسارُ هنا واحد** فلا شاشةَ تفلت منه
  const demo = demoActive();
  if (demo) {
    const answer = demoRequest(options.method ?? "GET", path, options.body, options.query ?? {});
    if (answer.kind === "data") return answer.data as T;
    if (answer.kind === "error") throw new ApiError(answer.status, answer.code, answer.message);
  }

  const headers: Record<string, string> = { "Accept-Language": language, ...clientVersion };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  const access = tokens.access();
  if (!demo && !options.anonymous && access) headers.Authorization = `Bearer ${access}`;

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
    // **يُبلَّغ أَرفض الخادمُ رمزاً أم لم يكن لدينا رمز** — والمحوُ للأوّل
    // وحدَه (القاعدةُ الثالثة من الأربع: «ردُّ الخادم بأن الجلسة لم تعد صالحة»)
    onSessionLost(serverRejectedToken);
  }

  // **الحافّةُ تقول إن الخادمَ خلفها لا يجيب** (البند ٥): «الخدمة متوقفة مؤقتاً» لا خطأٌ مجهول — وأيُّ جوابٍ غيرُه يعيد الحالَ سليماً
  if (isEdgeDown(response)) {
    setConnection("down");
    throw new ApiError(response.status, "server_down", tr("الخدمة متوقفة مؤقتاً، نعمل على إصلاحها"));
  }
  setConnection("ok");
  if (!response.ok) throw await toError(response);
  if (response.status === 204) return undefined as T;
  if (options.raw) return (await response.blob()) as T;
  try {
    const data = await response.json();
    // **إعداداتُ سوق العرض** — خدماتُه المبنيّةُ مشتعلة (`demo/engine.demoPatchConfig`)
    return (demo && path === "/config" ? demoPatchConfig(data) : data) as T;
  } catch {
    throw unexpectedResponse();
  }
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
  /** تاريخُ انتهاء صلاحية المستند — `YYYY-MM-DD`، ويُترك فارغاً لما لا ينتهي. */
  expiresOn?: string;
}

export async function upload<T>(
  path: string,
  file: File,
  options: UploadOptions = {},
): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  // **حقلٌ يُرسَل حين يُملأ وحدَه** (البند ب): خانةٌ فارغةٌ تُرسَل نصّاً فارغاً
  // فتصير `date` غيرَ صالحةٍ ويرتدّ الرفعُ كلُّه بـ422 — والوثيقةُ التي لا
  // تنتهي (صورةُ المركبة) خانتُها فارغةٌ بحقّ.
  if (options.expiresOn) form.append("expires_on", options.expiresOn);
  return sendForm<T>("PUT", path, form, options);
}

/** **نموذجٌ بأجزاءٍ متعدّدةٍ بفعلٍ يُسمّى** — الرفعُ نفسُه (النسبةُ والإلغاء) لطلبٍ يحمل حقولاً مع ملفّه: طلبُ الدفع بإيصاله
 * (SPEC §٧٣-هـ المرحلة ١). **و`upload` غلافٌ له بـ`PUT`** — فلا بابان يفترقان أوّلَ تعديل. */
export function sendForm<T>(
  method: "PUT" | "POST",
  path: string,
  form: FormData,
  options: UploadOptions = {},
): Promise<T> {
  // **وضعُ الضيف**: «أرسل ملاحظة» وحدَها تبلغ الخادم — بابُ الضيف برمزه، وتصل اللوحةَ موسومةً «ضيف»؛ وكلُّ رفعٍ غيرُها لا يُرسل
  if (demoActive()) {
    if (path !== "/feedback") {
      return Promise.reject(new ApiError(409, "demo_unavailable", tr("هذا غيرُ متاحٍ في وضع التجربة — سجّل حساباً لتجرّبه حقيقيّاً.")));
    }
    path = "/guest/feedback";
  }
  const access = demoActive() ? guestToken() : tokens.access();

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
    request.open(method, `${API_URL}${path}`);
    if (access) request.setRequestHeader("Authorization", `Bearer ${access}`); request.setRequestHeader("Accept-Language", language);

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
            tr("توقّف الرفع — انقطع الاتصال. أعد المحاولة"),
          ),
        );
        return;
      }
      reject(new DOMException(tr("أُلغي الرفع"), "AbortError"));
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
        new ApiError(0, "network_timeout", tr("انتهت مهلة الرفع — أعد المحاولة")),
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
          String(body.message ?? tr("تعذّر رفع الملف — أعد المحاولة")),
          undefined,
          body,
        ),
      );
    };

    armStall();
    request.send(form);
  });
}

export const api = {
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
  del: <T>(path: string, options: RequestOptions = {}) =>
    request<T>(path, { ...options, method: "DELETE" }),
  /** بايتاتٌ خام — للصور التي تمرّ بحارسِ الجلسة (صورةُ الراكب، البند ٥٢). */
  blob: (path: string, options: Omit<RequestOptions, "method" | "body"> = {}) =>
    request<Blob>(path, { ...options, method: "GET", raw: true }),
};
