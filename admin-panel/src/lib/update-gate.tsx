/** بوّابةُ التحديث عند الإقلاع — **البند ٨ (§39٫٨، §43)**.
 *
 * **ونسخةٌ واحدةٌ في ثلاثة تطبيقات، متطابقةٌ بايتاً ببايت** — يحرسها
 * `check:update-gate` (ومعها `update-gate.css`). **ولا تُستورد من مكانٍ ثالث**:
 * التطبيقاتُ ثلاثُ شجراتٍ مستقلّةٍ في هذا المستودع (لكلٍّ `package.json`
 * و`vite.config` وحزمتُه)، **واستيرادُ مكوّنٍ من خارج الشجرة يجرّ بناءً ثانياً
 * إلى داخل الأول**. فالنسخُ قرارٌ، **وحارسُه هو ما يمنعه أن يفترق** — كبطاقةِ
 * المتجر بحرفها.
 *
 * ## ما تفعله، وما لا تفعله
 *
 * **تسأل عند الإقلاع وعند كلِّ عودةٍ إلى التطبيق**: أيُّ تطبيقٍ أنا، وعلى أيِّ
 * نظام، وما رقمُ حزمتي — **والحكمُ يأتي محسوباً من الخلفية**
 * (`GET /public/app-version`). **ولا تقارن هنا رقمين**: ثلاثةُ تطبيقاتٍ تقارن
 * بأنفسها ثلاثُ نسخٍ من قاعدةٍ واحدة، تفترق أوّلَ ما تتغيّر **ولا شيءَ يفشل**.
 * **والعودةُ سؤالٌ ثانٍ** (2026-10-12): هاتفٌ يُبقي التطبيقَ في ذاكرته أيّاماً
 * لا يُقلعه من جديد، **وحدٌّ يُكتب في اللوحة يجب أن يبلغه حين يفتحه**.
 *
 * **والنظامُ يُرسل** (`android` · `ios`، قرارُ المالك 2026-10-12): رقمُ iOS
 * يُرقَّم وحدَه، **ولكلِّ نظامٍ صفُّه الحاكمُ ورابطُه** — فزرُّ «تحديث» يفتح ما
 * كُتب في اللوحة لهذا التطبيق على هذا النظام: صفحةَ التحميل اليوم، **والمتجرَ
 * يومَ يُنشر فيه** — بلا كودٍ ولا رفع.
 *
 * **ولا تعمل في متصفّح**: `Capacitor.isNativePlatform()` تحرسها — **ولا حزمةَ
 * في متصفّحٍ لتُحدَّث**، وشاشةُ «حدّث تطبيقك» أمام من يفتح موقعاً بابٌ مسدودٌ
 * بلا مخرج.
 *
 * **وشبكةٌ ساقطةٌ لا تقفل أحداً**: أيُّ خطأٍ في السؤال يُقرأ «لا تدخّل».
 * **والقفلُ عقوبةٌ على قِدَمٍ مثبَت**، لا على انقطاعٍ لحظة الإقلاع — ولو
 * قُفل عند الشكّ لَحُبس كلُّ من أقلع تطبيقَه في نفق. **وسقوطُ سؤال العودة لا
 * يرفع حكماً قائماً**: من حُجب لا يُفتح له البابُ لأن شبكتَه انقطعت.
 *
 * **ولا تعرف رقمَ حزمتها؟ لا تُقفل كذلك**: غلافٌ لا يجيب ملحقُه يُرسل بلا
 * رقم، **والخلفيةُ تجيب `ok`**.
 *
 * ## والإلزاميُّ نافذةٌ لا تُغلق، **ولا يعمل التطبيقُ تحتها**
 *
 * **نافذةٌ عائمةٌ بهوية TAXO 2.0** (قرارُ المالك 2026-10-12): رسالةٌ **نصُّها
 * من اللوحة** (`release_notes`)، وزرُّ «تحديث» — **بلا زرِّ إغلاقٍ وبلا خلفيةٍ
 * تُنقر**، ومخرجُها الزرُّ وحدَه. ولذلك لا يُكتب حدٌّ في اللوحة بلا رابطٍ
 * مطروقٍ قبله.
 *
 * **والتطبيقُ لا يُرسم تحتها أصلاً** — لا يُخفى: شاشةٌ مرسومةٌ تحت النافذة
 * تفتح مقابسَها وتسجّل جهازَها وتطلب ما تطلب، **وذاك هو «التطبيقُ القديمُ
 * يعمل»** وإن لم يُرَ. **ولا يُرسم قبل الحكم على الهاتف** حتى `WAIT_MS`:
 * أصحابُ النسخة القديمة لا يرون تطبيقَهم يعمل لحظةً ثمّ يُحجب — **ومن بطؤت
 * شبكتُه يُرسم له التطبيقُ بعد المهلة** ويُحجب إن وصل الحكمُ بعدها.
 *
 * **والاختياريُّ يُغلق ويسكت `reminder_hours`** — رقمٌ من الخلفية لا من هنا.
 * **والكتمُ في `localStorage` لا في الحالة**: من أغلق تنبيهاً ثم أقلع من جديد
 * بعد دقيقةٍ يراه ثانيةً، **وتنبيهٌ يعود في كلِّ إقلاعٍ يُقرأ عطباً**.
 *
 * ## ولا يقطع رحلةً ولا طلباً (الأمرُ العاشر، ٢٠٢٦-١٢-٢٧)
 *
 * **الإلزاميُّ ينتظر من هو في رحلةٍ أو طلبٍ أو تحصيل**: التطبيقُ يقول «مشغول» (`useUpdateBusy`)، **وتُحفظ لإقلاعٍ قادم** — فمن
 * أُغلق تطبيقُه وسط رحلته وفتحه يعود إلى رحلته لا إلى شاشة تحديث. وتظهر النافذةُ لحظةَ يفرغ. **وللمحفوظ عمر** (`BUSY_MAX_MS`):
 * علامةٌ نُسيت لا تعفي أحداً إلى الأبد.
 */

import { App } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { MouseEvent, ReactNode } from "react";

import { getAppVersion } from "@/api/endpoints";
import type { AppVersion } from "@/api/types";
import { tr } from "@/lib/i18n";
import { Icon } from "@/taxo2";
import "./update-gate.css";

/** التطبيقاتُ الثلاثة — **مرآةُ `ClientApp` في الخلفية**، ويحرسها `check:enums`. */
export type UpdateApp = "rider" | "driver" | "panel";

/** نظامُ الحزمة — **مرآةُ `ReleasePlatform` في الخلفية**. ولا `web`: لا حزمةَ في متصفّح. */
export type ReleasePlatform = "android" | "ios";

/** **المتجرُ الذي ثبّت الحزمة** — مرآةُ `ReleaseSource` في الخلفية (أمرُ المالك ٢٠/١١ السابع). */
export type ReleaseSource = "default" | "galaxy" | "huawei" | "xiaomi" | "oppo" | "vivo" | "honor" | "palm" | "uptodown" | "aptoide";

/** **متى يعود التنبيهُ الاختياريُّ** — لحظةٌ لا راية، فالمدّةُ تُضبط من اللوحة. */
const SNOOZE_KEY = "taxo.update.snoozed_until";

/** **سوقُ التطبيق لإقلاعٍ قادم** (SPEC §43، ٢٠٢٦-١١-٢٦) — حدُّ اللوحة لكلِّ دولة: البوّابةُ تسأل قبل أن تُعرف الدولة،
 *  فيُرسل آخرُ سوقٍ عرفه التطبيق (`setUpdateCountry`)، **وغيابُه الحدُّ العامّ** — فلا يُقفل أحدٌ بحدِّ دولةٍ لم يُعرف أنه منها.
 *  واللوحةُ لا تكتبه. */
const COUNTRY_KEY = "taxo.update.country";

export function setUpdateCountry(country: string): void {
  try {
    localStorage.setItem(COUNTRY_KEY, country);
  } catch {
    // تخزينٌ محجوب — يبقى الحدُّ العامّ
  }
}

function lastCountry(): string | null {
  try {
    const value = localStorage.getItem(COUNTRY_KEY);
    return value && /^[A-Z]{2}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

/** **«مشغول» — في رحلةٍ أو طلبٍ أو تحصيل** (الأمرُ العاشر ٢٠٢٦-١٢-٢٧): لحظةٌ لا راية، فما نُسي ينقضي وحدَه. */
const BUSY_KEY = "taxo.update.busy";
/** أطولُ من أيِّ رحلة، وأقصرُ من أن تعفي أحداً يوماً. */
const BUSY_MAX_MS = 6 * 60 * 60 * 1000;
/** تُجدَّد وهو مشغول — فرحلةٌ طويلةٌ لا تنقضي علامتُها وهي جارية. */
const BUSY_BEAT_MS = 5 * 60 * 1000;
/** بعد إقلاعٍ والعلامةُ محفوظة: يُسأل الخادمُ أفي رحلةٍ هو — **ولا جوابَ ليس «لا»**، فيُعاد السؤال. */
const BUSY_ASK_MS = 5_000;
/** **بين نهاية الرحلة وشاشة التحصيل لحظة** (قِيس على S21، بناء 2226): رُفعت الشجرةُ فيها فلم تُفتح شاشةُ التحصيل، وكابتنُ النقد لا
 *  يؤكّد ماله. فالفراغُ يُصدَّق بعد مهلة، وما فُتح فيها من تحصيلٍ أو دفعٍ أو تقييمٍ يعيد «مشغول». */
const BUSY_GRACE_MS = 10_000;
const busyListeners = new Set<() => void>();
/** تخزينٌ محجوبٌ لا يُسقط الحمايةَ في الفتحة نفسِها. */
let busyNow = false;

function updateBusy(): boolean {
  if (busyNow) return true;
  try {
    const age = Date.now() - Number(localStorage.getItem(BUSY_KEY) ?? "NaN");
    return age >= 0 && age < BUSY_MAX_MS;
  } catch {
    return false;
  }
}

function writeBusy(on: boolean): void {
  busyNow = on;
  try {
    if (on) localStorage.setItem(BUSY_KEY, String(Date.now()));
    else localStorage.removeItem(BUSY_KEY);
  } catch {
    // تخزينٌ محجوب — تبقى علامةُ هذه الفتحة وحدَها
  }
  for (const listener of busyListeners) listener();
}

function subscribeBusy(listener: () => void): () => void {
  busyListeners.add(listener);
  return () => busyListeners.delete(listener);
}

/** **يقول للبوّابة «لا تقطعني الآن»** — يُنادى من مكوّنٍ واحدٍ تحت الرحلة. و`idle` تسأل الخادم: **أفرغ حقّاً؟** (`true` = لا رحلة)،
 *  وتُنادى بعد إقلاعٍ وجد العلامةَ محفوظةً وحدَه؛ وسقوطُها يُقرأ «لا نعرف» فتبقى العلامةُ حتى يُعرف. */
export function useUpdateBusy(busy: boolean, idle: () => Promise<boolean>): void {
  const was = useRef(false);
  const ask = useRef(idle);
  ask.current = idle;
  useEffect(() => {
    if (busy) {
      was.current = true;
      writeBusy(true);
      const beat = window.setInterval(() => writeBusy(true), BUSY_BEAT_MS);
      return () => window.clearInterval(beat);
    }
    if (was.current) {
      const grace = window.setTimeout(() => {
        was.current = false;
        writeBusy(false);
      }, BUSY_GRACE_MS);
      return () => window.clearTimeout(grace);
    }
    if (!updateBusy()) return;
    let alive = true;
    let timer = 0;
    const settle = () => {
      void ask.current().then((free) => free, () => false).then((free) => {
        if (!alive) return;
        if (free) writeBusy(false);
        else timer = window.setTimeout(settle, BUSY_ASK_MS);
      });
    };
    timer = window.setTimeout(settle, BUSY_ASK_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [busy]);
}

/** **كم يُنتظر الحكمُ قبل رسم التطبيق على الهاتف** — سؤالٌ عامٌّ بلا جلسةٍ يجيب
 *  في أعشار الثانية، **وشبكةٌ أبطأُ من هذا لا تحبس أحداً**. */
const WAIT_MS = 2000;

/** **أيُرسم MapLibre في هذا الغلاف؟** (SPEC §١٠٥/٥، ٢٠٢٦-١١-١٦) — من حكم الإقلاع نفسِه (`open_map`)، والحدُّ رقمٌ في
 *  لوحة الإصدارات. **الغلافُ يحمّل الواجهةَ من خادمنا، فمفتاحُ السوق وحدَه يصل كلَّ غلافٍ قديم** — ورقمُ البناء هو الفرق.
 *
 *  **ويُحفظ لإقلاعٍ قادم**: بلا حفظٍ تُرسم Mapbox ثمّ تُبدَّل بعد الجواب في كلِّ فتحة. **وسؤالٌ ساقطٌ لا يمحو المحفوظ**،
 *  كما لا يمحو حكماً قائماً. **وفي المتصفّح لا غلاف** — فيحكمه مفتاحُ السوق وحدَه. */
const OPEN_MAP_KEY = "taxo.shell.open_map";
const openMapListeners = new Set<() => void>();
let shellOpenMap = (() => {
  try {
    return localStorage.getItem(OPEN_MAP_KEY) === "1";
  } catch {
    return false;
  }
})();

function rememberShellOpenMap(allowed: boolean): void {
  if (allowed === shellOpenMap) return;
  shellOpenMap = allowed;
  try {
    localStorage.setItem(OPEN_MAP_KEY, allowed ? "1" : "0");
  } catch {
    // تخزينٌ محجوب — يُسأل ثانيةً في الإقلاع القادم، ولا تسقط شاشة
  }
  for (const listener of openMapListeners) listener();
}

function subscribeOpenMap(listener: () => void): () => void {
  openMapListeners.add(listener);
  return () => openMapListeners.delete(listener);
}

/** **أيأذن الغلافُ بالخريطة المفتوحة؟** — المتصفّحُ نعم دائماً، والغلافُ بحكم رقمه. */
export function useShellOpenMap(): boolean {
  const allowed = useSyncExternalStore(subscribeOpenMap, () => shellOpenMap);
  return !Capacitor.isNativePlatform() || allowed;
}

/** **«يوجد تحديث» من Google Play داخل التطبيق** (SPEC §١٠٣ المرحلة A/8، أمرُ المالك ٢٠٢٦-١١-١٦) — **فوق الرابط لا مكانه**:
 *  الحكمُ (إلزاميٌّ أو اختياريّ) يبقى من لوحة الإصدارات كما هو، **وزرُّ «تحديث» يجرّب Play أوّلاً** — فوريّاً للإلزاميّ ومرناً للاختياريّ —
 *  **وإن لم يقدر Play** (نسخةٌ من صفحة التنزيل، غلافٌ بلا الملحق، مفتاحٌ مطفأ) **يُفتح الرابطُ كما كان حرفاً**.
 *
 *  **والمفتاحُ لكلِّ دولة** (`in_app_update`) يكتبه التطبيقُ بعد أن يعرف سوقَه (`setPlayInAppUpdate`) ويُحفظ لإقلاعٍ قادم —
 *  فالبوّابةُ تحكم قبل أن تُعرف الدولة. **واللوحةُ لا تكتبه**: لا Play لها، فيبقى الرابط. */
const PLAY_KEY = "taxo.update.play";
const appUpdate = registerPlugin<{
  start(options: { immediate: boolean }): Promise<{ started: boolean }>;
  source(): Promise<{ installer: string | null; gms: boolean }>;
}>("AppUpdate");

/** **من أيِّ متجرٍ ثُبّتت الحزمة** (أمرُ المالك ٢٠/١١ السابع) — مثبِّتُ الحزمة كما يقوله الهاتف، **فلكلِّ متجرٍ رابطُه وحدُّه في اللوحة**.
 *  **وGoogle Play وصفحةُ التحميل وكلُّ غلافٍ قديمٍ بلا الدالّة = `default`**: لا يُرسل شيءٌ جديد، فالسؤالُ والجوابُ ما كانا حرفاً. */
const INSTALLERS: Record<string, ReleaseSource> = {
  "com.sec.android.app.samsungapps": "galaxy",
  "com.huawei.appmarket": "huawei",
  "com.xiaomi.mipicks": "xiaomi",
  "com.xiaomi.market": "xiaomi",
  "com.heytap.market": "oppo",
  "com.oppo.market": "oppo",
  "com.vivo.appstore": "vivo",
  "com.bbk.appstore": "vivo",
  "com.hihonor.appmarket": "honor",
  "com.transsnet.store": "palm",
  "net.bat.store": "palm",
  "com.uptodown": "uptodown",
  "cm.aptoide.pt": "aptoide",
};

let storeSource: ReleaseSource = "default";

/** **أفي الهاتف خدماتُ Google؟** — `null` ما لم يُجب الغلاف. هاتفٌ بلاها لا يفتح Play، **فلا يُقفل بابٌ مفتاحُه هناك** (الخادمُ يحكم). */
let hasPlayServices: boolean | null = null;

/** **رقمُ أندرويد كما يقوله المتصفّح** — ما دون ما تدعمه النسخةُ الجديدة لا يُقفل: لا شيءَ يُنزّله ليخرج. */
function androidMajor(): number | null {
  const found = /Android (\d+)/.exec(navigator.userAgent);
  return found ? Number(found[1]) : null;
}

async function sourceOf(): Promise<ReleaseSource> {
  if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("AppUpdate")) return "default";
  try {
    const answer = await appUpdate.source();
    hasPlayServices = typeof answer.gms === "boolean" ? answer.gms : null;
    return INSTALLERS[answer.installer ?? ""] ?? "default";
  } catch {
    // غلافٌ قبل الدالّة — يبقى ما كان
    return "default";
  }
}

export function setPlayInAppUpdate(enabled: boolean): void {
  try {
    localStorage.setItem(PLAY_KEY, enabled ? "1" : "0");
  } catch {
    // تخزينٌ محجوب — يبقى الرابطُ كما كان
  }
}

function playUpdateAllowed(): boolean {
  if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("AppUpdate")) return false;
  // **حزمةُ متجرٍ آخر تُحدَّث من متجرها** — رابطُ صفِّه في اللوحة، لا Play
  if (storeSource !== "default") return false;
  try {
    return localStorage.getItem(PLAY_KEY) === "1";
  } catch {
    return false;
  }
}

/** **Play أوّلاً، والرابطُ بعده** — وإن لم يبدأ Play يُعاد النقرُ على الرابط نفسِه فيجري كما كان (`data-via-link`). */
function updateClick(immediate: boolean) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (!playUpdateAllowed()) return;
    const anchor = event.currentTarget;
    if (anchor.dataset.viaLink === "1") {
      delete anchor.dataset.viaLink;
      return;
    }
    event.preventDefault();
    void appUpdate
      .start({ immediate })
      .then((answer) => answer.started, () => false)
      .then((started) => {
        if (started) return;
        anchor.dataset.viaLink = "1";
        anchor.click();
      });
  };
}

function snoozedUntil(): number {
  try {
    return Number(localStorage.getItem(SNOOZE_KEY) ?? "0") || 0;
  } catch {
    return 0;
  }
}

/** **النظامُ كما يقوله الغلاف** — وما ليس أندرويد ولا iOS لا يسأل. */
function platformOf(): ReleasePlatform | null {
  const name = Capacitor.getPlatform();
  return name === "android" || name === "ios" ? name : null;
}

/** يسأل الخلفيةَ مرّةً — **وكلُّ سقوطٍ يُقرأ «لا جواب»**.
 *
 * **ويمرّ بطبقة الأبواب** (`api/endpoints.ts`) لا بـ`fetch` عارٍ: عنوانُ
 * الخادم والمهلةُ وشكلُ الخطأ في بيتٍ واحد، **و`check:contract` يقابل كلَّ
 * نداءٍ بفعلٍ ومسارٍ في الخلفية** — ونداءٌ يبني عنوانَه بيده يقفز فوقه.
 */
async function ask(app: UpdateApp): Promise<AppVersion | null> {
  if (!Capacitor.isNativePlatform()) return null;
  const platform = platformOf();
  if (platform === null) return null;

  let build: number | null = null;
  try {
    const info = await App.getInfo();
    const parsed = Number(info.build);
    build = Number.isFinite(parsed) ? parsed : null;
  } catch {
    build = null;
  }

  storeSource = await sourceOf();

  try {
    return await getAppVersion(app, build, platform, storeSource === "default" ? null : storeSource, lastCountry(), {
      android: platform === "android" ? androidMajor() : null,
      gms: hasPlayServices,
    });
  } catch {
    return null;
  }
}

export function UpdateGate({
  app,
  children,
}: {
  app: UpdateApp;
  children: ReactNode;
}) {
  const [verdict, setVerdict] = useState<AppVersion | null>(null);
  // **في المتصفّح لا سؤالَ فلا انتظار**؛ وعلى الهاتف يُنتظر الحكمُ أو المهلة
  const [settled, setSettled] = useState(() => !Capacitor.isNativePlatform());
  const [muted, setMuted] = useState(() => Date.now() < snoozedUntil());
  // **من في رحلةٍ أو طلبٍ لا يُقطع** — تظهر النافذةُ لحظةَ يفرغ
  const busy = useSyncExternalStore(subscribeBusy, updateBusy);

  useEffect(() => {
    let alive = true;
    const check = () => {
      void ask(app).then((answer) => {
        if (!alive) return;
        // **سؤالٌ ساقطٌ لا يمحو حكماً قائماً** — ومن حُجب يبقى محجوباً
        if (answer !== null) {
          setVerdict(answer);
          rememberShellOpenMap(answer.open_map === true);
        }
        setSettled(true);
      });
    };
    check();
    const timer = window.setTimeout(() => {
      if (alive) setSettled(true);
    }, WAIT_MS);
    // **العودةُ إلى التطبيق سؤالٌ ثانٍ** — بحدث الصفحة لا بإضافةٍ أصليّة،
    // فيعمل على كلِّ غلافٍ مهما قدُم
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    // **ومن أقلع بلا شبكةٍ يُسأل حين تعود** — وإلا بقي بلا حكمٍ حتى يخرج ويعود
    window.addEventListener("online", check);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [app]);

  const mute = useCallback(() => {
    const hours = verdict?.reminder_hours ?? 24;
    try {
      localStorage.setItem(
        SNOOZE_KEY,
        String(Date.now() + hours * 60 * 60 * 1000),
      );
    } catch {
      // تخزينٌ ممتلئٌ أو محجوب — يعود التنبيهُ في الإقلاع القادم، ولا تسقط شاشة
    }
    setMuted(true);
  }, [verdict]);

  if (verdict?.state === "forced" && verdict.download_url && !busy) {
    return <Blocking verdict={verdict} />;
  }
  if (!settled) return null;

  return (
    <>
      {children}
      {verdict?.state === "optional" && verdict.download_url && !muted ? (
        <Notice verdict={verdict} onMute={mute} />
      ) : null}
    </>
  );
}

/** **نافذةٌ عائمةٌ بلا مخرجٍ إلا «تحديث»** — ولا زرَّ إغلاقٍ فيها بقصد.
 *
 * **والرسالةُ نصُّ اللوحة كما كُتب** (`release_notes`)، والعنوانُ والزرُّ ثابتان.
 * **والزرُّ رابطٌ لا نداءُ إضافة**: الغلافُ يفتح كلَّ عنوانٍ خارج نطاقه في
 * متصفّح الهاتف أو في المتجر، **فيعمل على غلافٍ بلا `AppLauncher`** — وهذه
 * شاشةٌ لا مخرجَ منها إلا هو، فلا تعلّق مخرجَها بإضافةٍ قد تغيب.
 */
function Blocking({ verdict }: { verdict: AppVersion }) {
  // **إطارُ الإقلاع يُرفع هنا** (قِيس 2026-10-12): `#boot` في `index.html` عقدةٌ `fixed` بطبقة 100 **يرفعها الترحيبُ
  // حين يُركَّب** (`lib/splash.ts` → `removeBootFrame`) — **والترحيبُ لا يُركَّب تحت هذه النافذة**. فبقي الإطارُ فوقها:
  // النافذةُ في DOM ولا يراها أحد، وصاحبُ النسخة القديمة يرى شعارَ الإقلاع إلى الأبد. **والنداءُ هنا لا الاستيراد**:
  // اللوحةُ بلا `splash.ts` وبلا إطار — فهو لا شيءَ هناك، والملفُّ واحدٌ في الثلاثة.
  useLayoutEffect(() => {
    document.getElementById("boot")?.remove();
  }, []);
  return (
    <div
      className="t2 t2-update"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="t2-update-title"
      aria-describedby="t2-update-text"
    >
      <div className="t2-update-card">
        <div className="t2-update-scroll">
          <span className="t2-update-mark" aria-hidden="true">
            <Icon name="system_update" />
          </span>
          <h1 id="t2-update-title" className="t2-update-title">
            {tr("تحديثٌ مطلوبٌ للمتابعة")}
          </h1>
          <p id="t2-update-text" className="t2-update-text">
            {verdict.release_notes ||
              tr("هذه النسخةُ لم تعد مدعومة، ولا يمكن استعمالُ التطبيق قبل تحديثها.")}
          </p>
        </div>
        <a
          href={verdict.download_url ?? "#"}
          target="_blank"
          rel="noreferrer"
          onClick={updateClick(true)}
          className="t2-button action t2-update-go"
        >
          {tr("تحديث")}
        </a>
      </div>
    </div>
  );
}

/** **تنبيهٌ يُغلق** — ويسكت المدّةَ التي تقولها اللوحة. */
function Notice({
  verdict,
  onMute,
}: {
  verdict: AppVersion;
  onMute: () => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-modal p-14">
      <div className="rounded-18 border border-line bg-surface p-16 shadow-toast">
        <h2 className="text-13.5 font-bold text-ink">{tr("تحديثٌ جديدٌ متاح")}</h2>
        {verdict.release_notes ? (
          <p className="mt-7 whitespace-pre-line text-11.5 leading-note text-muted">
            {verdict.release_notes}
          </p>
        ) : null}
        <div className="mt-12 flex gap-9">
          <a
            href={verdict.download_url ?? "#"}
            target="_blank"
            rel="noreferrer"
            onClick={updateClick(false)}
            className="flex-1 rounded-14 bg-accent px-14 py-11 text-center text-12.5 font-bold text-accent-ink"
          >
            {tr("حدّث الآن")}
          </a>
          <button
            type="button"
            onClick={onMute}
            className="rounded-14 border border-line px-14 py-11 text-12.5 text-muted"
          >
            {tr("لاحقاً")}
          </button>
        </div>
      </div>
    </div>
  );
}
